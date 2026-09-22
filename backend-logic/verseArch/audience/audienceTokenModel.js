/**
 * Audience token storage (Track A / A2c, R7).
 *
 * Reads are by hash only — the raw token is never stored, so there is nothing
 * else to look one up by. Expiry and revocation are NOT filtered here: the row
 * is returned as it is and judged per request by the contract, so a caller can
 * distinguish "no such token" from "revoked" in its own logs without a second
 * query, and no cache can hold a stale liveness answer.
 */
import { supabase } from "../../shared/db.js";

export const TOKENS_TABLE = "audience_service_tokens";
export const GRANTS_TABLE = "audience_token_verse_grants";

const TOKEN_COLUMNS = "id, label, token_hash, token_tail, scopes, expires_at, revoked_at, last_used_at, created_at";
const GRANT_COLUMNS = "token_id, verse_id, granted_owner_user_id, granted_at, revoked_at";

export function isAudienceStoreMissing(error) {
  const code = String(error?.code || "");
  const message = String(error?.message || "").toLowerCase();
  return code === "42P01" || code === "PGRST205" || message.includes("does not exist");
}

export async function fetchTokenByHash(tokenHash) {
  const { data, error } = await supabase
    .from(TOKENS_TABLE)
    .select(TOKEN_COLUMNS)
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function listGrants(tokenId) {
  const { data, error } = await supabase
    .from(GRANTS_TABLE)
    .select(GRANT_COLUMNS)
    .eq("token_id", tokenId)
    .is("revoked_at", null);
  if (error) throw error;
  return data || [];
}

/** Current owners for the granted Verses, to enforce grant-ends-on-transfer. */
export async function fetchVerseOwners(verseIds) {
  if (!verseIds?.length) return new Map();
  const { data, error } = await supabase
    .from("verses")
    .select("verse_id, owner_user_id, slug, status")
    .in("verse_id", verseIds);
  if (error) throw error;
  const owners = new Map();
  for (const row of data || []) owners.set(Number(row.verse_id), Number(row.owner_user_id));
  return owners;
}

/** The granted Verses' identity, for the health listing. */
export async function fetchVerses(verseIds) {
  if (!verseIds?.length) return [];
  const { data, error } = await supabase
    .from("verses")
    .select("verse_id, slug, owner_user_id, status, founding_at")
    .in("verse_id", verseIds)
    .order("verse_id", { ascending: true });
  if (error) throw error;
  return data || [];
}

/**
 * The ONE write either read path performs, and the reason it is isolated here:
 * it touches the token registry, never a product table, and a failure is
 * swallowed by the caller. It is bookkeeping, not product state.
 */
export async function touchLastUsed(tokenId, at = new Date().toISOString()) {
  const { error } = await supabase
    .from(TOKENS_TABLE)
    .update({ last_used_at: at })
    .eq("id", tokenId);
  if (error) throw error;
  return true;
}

/** Feedback for one Verse. Only the fields the brief allows leave this query. */
export async function listVerseFeedback({ verseId, limit, beforeCreatedAt = null }) {
  let query = supabase
    .from("feedback_submissions")
    // No staff notes, no assigned_to, no first_viewed_*, no reporter identity.
    .select("id, verse_id, category, status, subject, body, created_at, updated_at")
    .eq("verse_id", Number(verseId))
    .order("created_at", { ascending: false })
    .limit(limit);
  if (beforeCreatedAt) query = query.lt("created_at", beforeCreatedAt);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export const audienceTokenModel = Object.freeze({
  isAudienceStoreMissing,
  fetchTokenByHash,
  listGrants,
  fetchVerseOwners,
  fetchVerses,
  touchLastUsed,
  listVerseFeedback,
});
