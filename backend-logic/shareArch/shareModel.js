/**
 * Share Resolver Model — Public, auth-free reads of shareable objects.
 *
 * Each function returns the raw row + the minimum joined fields needed by
 * the public payload contracts. Returns null if the object doesn't exist.
 * Does NOT enforce shareability — the service layer applies those rules so
 * that "exists but not public" can return a clean explicit failure
 * separate from "doesn't exist".
 */

import { supabase } from "../shared/db.js";
import { signalVersePostStats } from "../realtimeArch/verseStatsSignal.js";
import { servedTrackerSnapshot } from "../verseArch/services/trackerShareSnapshot.js";
import {
  getEffectiveProfileVisibility,
  toProfileVisibilityField,
} from "../roraArch/contracts/profileVisibility.js";

/**
 * Overlay the effective profile visibility onto a profile row.
 *
 * The share gates (`isProfileShareable`, `isTrackerShareable`) read
 * `profile.privacy_settings.profileVisibility`. That key is a legacy fallback
 * present on no live profile row — the authority is `rora_main_settings`. Both
 * gates therefore saw `undefined`, defaulted to "public", and shared profiles
 * whose owners had chosen otherwise in Settings. Resolving here keeps both
 * gates pure.
 */
async function withShareVisibility(userId, profile) {
  if (!userId) return profile || null;
  const legacy = profile?.privacy_settings || {};
  const visibility = await getEffectiveProfileVisibility(userId, legacy);
  return {
    ...(profile || {}),
    privacy_settings: { ...legacy, ...toProfileVisibilityField(visibility) },
  };
}

// ──────────────────────────────────────────────────────────────────────
// Posts (rora_posts) — both Main posts and Verse aesthetic posts
// ──────────────────────────────────────────────────────────────────────

// Note: rora_posts does NOT have `scope` or `verse_id` columns. Verse-vs-Main
// is determined entirely by `verse_type` (NULL for Main, set for Verse posts)
// and `verse_subaccount_id`. Selecting non-existent columns makes Postgres
// reject the whole row, which is what previously broke every share resolve.
const POST_PUBLIC_COLUMNS = [
  "id",
  "user_id",
  "verse_subaccount_id",
  "verse_type",
  "post_type",
  "text_content",
  "media",
  "hashtags",
  "metadata",
  "visibility",
  "content_family",
  "layout_family",
  "focus_mode",
  "composition_mode",
  "video_duration_class",
  "created_at",
  "like_count",
  "comment_count",
  "share_count",
  "view_count",
  "save_count",
].join(", ");

/**
 * Fetch a Main post (verse_type IS NULL) by id. Returns null if not found.
 */
export async function getMainPostForShare(postId) {
  const numericId = Number(postId);
  if (!Number.isFinite(numericId) || numericId <= 0) return null;

  const { data, error } = await supabase
    .from("rora_posts")
    .select(POST_PUBLIC_COLUMNS)
    .eq("id", numericId)
    .is("verse_type", null)
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

/**
 * Fetch a Verse post (verse_type set) by id. Returns null if not found.
 */
export async function getVersePostForShare(postId) {
  const numericId = Number(postId);
  if (!Number.isFinite(numericId) || numericId <= 0) return null;

  const { data, error } = await supabase
    .from("rora_posts")
    .select(POST_PUBLIC_COLUMNS)
    .eq("id", numericId)
    .not("verse_type", "is", null)
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

// ──────────────────────────────────────────────────────────────────────
// Boards (verse_boards)
// ──────────────────────────────────────────────────────────────────────

const BOARD_PUBLIC_COLUMNS =
  "id, verse_type, subaccount_id, name, description, is_private, cover_image_url, cover_image_object_key, created_at, updated_at";

export async function getBoardForShare(boardId) {
  const sanitized = String(boardId || "").trim();
  if (!sanitized) return null;

  // Accept both numeric and non-numeric IDs — let Supabase handle coercion.
  const { data, error } = await supabase
    .from("verse_boards")
    .select(BOARD_PUBLIC_COLUMNS)
    .eq("id", sanitized)
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

/**
 * Fetch a small preview window of board items (post ids only) so the public
 * payload can show a collage. Capped intentionally low.
 */
export async function getBoardPreviewItems(boardId, limit = 6) {
  const sanitized = String(boardId || "").trim();
  if (!sanitized) return [];

  const cap = Math.max(1, Math.min(Number(limit) || 6, 12));

  const { data, error } = await supabase
    .from("verse_board_items")
    .select("post_id, sort_index, added_at")
    .eq("board_id", sanitized)
    .order("sort_index", { ascending: true })
    .order("added_at", { ascending: false })
    .limit(cap);

  if (error) throw error;
  return data || [];
}

/**
 * Total item count for a board (cheap aggregate).
 */
export async function getBoardItemCount(boardId) {
  const sanitized = String(boardId || "").trim();
  if (!sanitized) return 0;

  const { count, error } = await supabase
    .from("verse_board_items")
    .select("post_id", { count: "exact", head: true })
    .eq("board_id", sanitized);

  if (error) throw error;
  return count || 0;
}

/**
 * Lookup posts by id (used for board preview thumbnails). Public-safe columns only.
 */
export async function getPostsByIds(postIds) {
  const ids = Array.from(
    new Set((postIds || []).map((id) => Number(id)).filter((n) => Number.isFinite(n) && n > 0))
  );
  if (!ids.length) return [];

  const { data, error } = await supabase
    .from("rora_posts")
    .select("id, media, text_content, created_at, visibility")
    .in("id", ids);

  if (error) throw error;
  return data || [];
}

// ──────────────────────────────────────────────────────────────────────
// Profiles (rora + user_profiles)
// ──────────────────────────────────────────────────────────────────────

/**
 * Resolve a profile by either numeric user id OR username slug.
 * Returns { user, profile } or null. The id parameter accepts both numeric
 * ids ("123") and usernames ("alice"); the resolver tries numeric first.
 */
export async function getProfileForShare(idOrUsername) {
  const raw = String(idOrUsername || "").trim();
  if (!raw) return null;

  let user = null;

  const numericId = Number(raw);
  if (Number.isInteger(numericId) && numericId > 0) {
    const { data, error } = await supabase
      .from("rora")
      .select("id, username, name, created_at")
      .eq("id", numericId)
      .maybeSingle();
    if (error) throw error;
    user = data || null;
  }

  if (!user) {
    // Case-insensitive EXACT match: `%`, `_` and `\` in a link are literal
    // characters, never a pattern that could match someone else (MAIN-B5).
    const exact = raw.replace(/[\\%_]/g, (ch) => `\\${ch}`);
    const { data, error } = await supabase
      .from("rora")
      .select("id, username, name, created_at")
      .ilike("username", exact)
      .maybeSingle();
    if (error) throw error;
    user = data || null;
  }

  if (!user) return null;

  // Real user_profiles columns (per migration 001): id, user_id,
  // profile_picture, banner_picture, bio, background_image, privacy_settings.
  // There is NO profile_visibility column — visibility lives inside the
  // privacy_settings JSONB as `privacy_settings.profileVisibility`. Selecting
  // a non-existent column makes Postgres reject the whole row (500), which
  // is what previously broke every profile-driven share resolve.
  const { data: profile, error: profErr } = await supabase
    .from("user_profiles")
    .select("user_id, bio, profile_picture, banner_picture, background_image, privacy_settings")
    .eq("user_id", user.id)
    .maybeSingle();
  if (profErr) throw profErr;

  return { user, profile: await withShareVisibility(user?.id, profile) };
}

/**
 * MAIN-B5 C5-9.15: whether an account's content is hidden by its lifecycle
 * (deleted, banned, suspended) — the same database authority Main's post reads
 * use (`account_content_hidden_v1`, then `account_is_hidden`). A failed check
 * hides: a link card is not worth showing a hidden account.
 */
export async function isAccountHiddenForShare(userId, { strict = false } = {}) {
  for (const fn of ["account_content_hidden_v1", "account_is_hidden"]) {
    const { data, error } = await supabase.rpc(fn, { p_user_id: Number(userId) });
    if (!error) return strict ? data !== false : data === true;
    if (strict) throw error;
    if (!["PGRST202", "42883"].includes(String(error.code || "").toUpperCase())) throw error;
  }
  return true;
}

/** W-05 crawler authority: no catalog-card exception for a withheld Verse. */
export async function isVerseReleasedForPreview(verseId, ownerId) {
  const { data, error } = await supabase.from("moderation_subject_state")
    .select("visibility_state").eq("subject_type", "verse").eq("subject_id", String(verseId)).maybeSingle();
  if (error) throw error;
  if (data && data.visibility_state !== "visible") return false;
  if (ownerId != null) {
    // Unlike the legacy JSON fallback, unknown/missing authority is not public.
    if (await isAccountHiddenForShare(ownerId, { strict: true })) return false;
  }
  return true;
}

/**
 * Cheap public counts for a profile preview. Uses head:true so no rows are
 * pulled — only the count. Failures degrade silently to 0 because counts
 * are nice-to-have, not load-bearing for the share contract.
 */
export async function getProfilePublicCounts(userId) {
  const numericId = Number(userId);
  if (!Number.isFinite(numericId) || numericId <= 0) {
    return { contentCount: 0, friendCount: 0, joinedVerseCount: 0, subaccountCount: 0 };
  }

  const counts = { contentCount: 0, friendCount: 0, joinedVerseCount: 0, subaccountCount: 0 };

  try {
    const { count } = await supabase
      .from("rora_posts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", numericId)
      .is("verse_type", null)
      .or("visibility.eq.public,visibility.is.null");
    counts.contentCount = count || 0;
  } catch {
    /* non-fatal */
  }

  try {
    const { count } = await supabase
      .from("friends")
      .select("friend_id", { count: "exact", head: true })
      .eq("user_id", numericId);
    counts.friendCount = count || 0;
  } catch {
    /* non-fatal */
  }

  try {
    const { count } = await supabase
      .from("verse_sub_accounts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", numericId)
      .is("deactivated_at", null);
    counts.joinedVerseCount = count || 0;
    counts.subaccountCount = count || 0;
  } catch {
    /* non-fatal */
  }

  return counts;
}

export async function getProfilePublicContent(userId, limit = 18) {
  const numericId = Number(userId);
  if (!Number.isFinite(numericId) || numericId <= 0) return [];

  const cap = Math.max(1, Math.min(Number(limit) || 18, 24));

  const { data, error } = await supabase
    .from("rora_posts")
    .select("id, post_type, text_content, media, created_at, like_count, comment_count, share_count, visibility")
    .eq("user_id", numericId)
    .is("verse_type", null)
    .or("visibility.eq.public,visibility.is.null")
    .order("created_at", { ascending: false })
    .limit(cap);

  if (error) throw error;
  return data || [];
}

// ──────────────────────────────────────────────────────────────────────
// Subaccount → user lookup (for verse posts and boards)
// ──────────────────────────────────────────────────────────────────────

/**
 * Resolve { userId, username, verseId, verseSlug, defaultSurface, ... }
 * from a verse subaccount id. Used to attach a public-safe creator
 * identity AND canonical verse routing identity to verse posts and boards.
 *
 * PHASE 11A Task 3 — augmented to read the joined verses row so callers
 * receive numeric `verseId`, `verseSlug`, `isPredefined`, and the
 * compiled-payload `defaultSurface`. This is what allows self-verse
 * shares to identify the correct verse INSTANCE instead of collapsing to
 * the legacy template key.
 */
export async function getCreatorForSubaccount(subaccountId) {
  const numericId = Number(subaccountId);
  if (!Number.isFinite(numericId) || numericId <= 0) return null;

  const { data: subAcc, error: subErr } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, verse_id, profiledata")
    .eq("id", numericId)
    .maybeSingle();
  if (subErr) throw subErr;
  if (!subAcc) return null;

  let user = null;
  if (subAcc.user_id) {
    const { data, error } = await supabase
      .from("rora")
      .select("id, username, name")
      .eq("id", subAcc.user_id)
      .maybeSingle();
    if (error) throw error;
    user = data || null;
  }

  let verseRouting = null;
  if (subAcc.verse_id) {
    const { data: verseRow, error: verseErr } = await supabase
      .from("verses")
      .select("verse_id, slug, is_predefined, template_key, compiled_payload")
      .eq("verse_id", subAcc.verse_id)
      .maybeSingle();
    if (verseErr) throw verseErr;
    if (verseRow) {
      const manifest = verseRow.compiled_payload?.manifest || null;
      const defaultSurface = manifest?.runtime?.defaultSurface || null;
      verseRouting = {
        verseId:        Number(verseRow.verse_id),
        verseSlug:      verseRow.slug || null,
        isPredefined:   verseRow.is_predefined === true,
        templateKey:    verseRow.template_key || null,
        defaultSurface: typeof defaultSurface === "string" && defaultSurface.trim() ? defaultSurface : null,
        verseKind:      verseRow.is_predefined === true ? "predefined" : "self_verse",
      };
    }
  }

  return {
    subaccountId: subAcc.id,
    verseType: subAcc.versetype,
    userId: user?.id || subAcc.user_id || null,
    username: user?.username || subAcc.profiledata?.username || null,
    displayName: user?.name || subAcc.profiledata?.name || null,
    profilePicture: subAcc.profiledata?.pfp || null,
    // Phase 11A canonical verse routing identity. NULL when the
    // subaccount predates the verse_id backfill or refers to a legacy
    // template-only seat.
    verseRouting,
  };
}

// ──────────────────────────────────────────────────────────────────────
// Aesthetic Tracker (verse_sub_accounts.acc_settings.aesthetic_tracker)
// ──────────────────────────────────────────────────────────────────────

/**
 * Resolve everything the public tracker payload needs from a single
 * subaccount id: the seat itself (acc_settings holds the cached tracker
 * snapshot), the owning user, that user's profile (for the public/private
 * shareability gate), and the canonical verse routing identity.
 *
 * Returns { subAcc, user, profile, verseRouting, snapshot } or null when the
 * seat doesn't exist. Does NOT enforce shareability — the service layer
 * decides whether the snapshot is publicly resolvable.
 */
export async function getTrackerForShare(subaccountId) {
  const numericId = Number(subaccountId);
  if (!Number.isFinite(numericId) || numericId <= 0) return null;

  const { data: subAcc, error: subErr } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, verse_id, profiledata, acc_settings, deactivated_at")
    .eq("id", numericId)
    .maybeSingle();
  if (subErr) throw subErr;
  if (!subAcc) return null;

  // Release 2.2.19 (owner item 8): the snapshot the tracker serves
  // (verse_tracker_snapshots, its public projection); the frozen
  // acc_settings copy only for a persona without a row.
  const snapshot = await servedTrackerSnapshot({ subaccountId: subAcc.id, verseType: subAcc.versetype, accSettings: subAcc.acc_settings });

  let user = null;
  if (subAcc.user_id) {
    const { data, error } = await supabase
      .from("rora")
      .select("id, username, name, created_at")
      .eq("id", subAcc.user_id)
      .maybeSingle();
    if (error) throw error;
    user = data || null;
  }

  let profile = null;
  if (subAcc.user_id) {
    const { data, error } = await supabase
      .from("user_profiles")
      .select("user_id, bio, profile_picture, banner_picture, background_image, privacy_settings")
      .eq("user_id", subAcc.user_id)
      .maybeSingle();
    if (error) throw error;
    profile = data || null;
  }

  let verseRouting = null;
  if (subAcc.verse_id) {
    const { data: verseRow, error: verseErr } = await supabase
      .from("verses")
      .select("verse_id, slug, is_predefined, template_key, compiled_payload")
      .eq("verse_id", subAcc.verse_id)
      .maybeSingle();
    if (verseErr) throw verseErr;
    if (verseRow) {
      const manifest = verseRow.compiled_payload?.manifest || null;
      const defaultSurface = manifest?.runtime?.defaultSurface || null;
      verseRouting = {
        verseId:        Number(verseRow.verse_id),
        verseSlug:      verseRow.slug || null,
        isPredefined:   verseRow.is_predefined === true,
        templateKey:    verseRow.template_key || null,
        defaultSurface: typeof defaultSurface === "string" && defaultSurface.trim() ? defaultSurface : null,
        verseKind:      verseRow.is_predefined === true ? "predefined" : "self_verse",
      };
    }
  }

  return {
    subAcc,
    user,
    profile: await withShareVisibility(subAcc?.user_id, profile),
    verseRouting,
    snapshot,
  };
}

// ──────────────────────────────────────────────────────────────────────
// Lightweight attribution (Phase S6)
// ──────────────────────────────────────────────────────────────────────

/**
 * Best-effort: increment share_count on a post when its public share link
 * is opened. Uses the existing increment_share_count RPC. Swallows errors —
 * attribution must never break the share contract.
 */
export async function incrementPostShareOpen(postId) {
  const numericId = Number(postId);
  if (!Number.isFinite(numericId) || numericId <= 0) return;
  try {
    const { error } = await supabase.rpc("increment_share_count", { p_post_id: numericId });
    if (!error) signalVersePostStats(numericId);
  } catch {
    /* attribution is non-load-bearing */
  }
}
