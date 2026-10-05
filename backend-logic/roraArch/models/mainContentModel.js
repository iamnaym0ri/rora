import { insertOperationRow } from "../reliability/operationIdentity.js";
/**
 * Main Content Model
 *
 * Database layer for Main-native content (posts + tweets).
 * Uses cursor pagination and direct Supabase queries.
 * RPCs are kept for toggle_like and create_interaction where atomic behavior matters;
 * list/read operations use direct queries for deterministic cursor control.
 */

import { mainPostAudience, restrictMainPostQuery } from "../contracts/mainPostAudience.js";
import { supabase } from "../../shared/db.js";
import {
  getEffectiveProfileVisibilityMany,
  toProfileVisibilityField,
} from "../contracts/profileVisibility.js";

// Strict cursor format. The cursor is `${created_at}|${id}` and gets
// embedded into a PostgREST `.or()` filter, so the parts must not contain
// `,`, `(`, or `)`. These regexes reject any such chars, which makes the
// values safe to interpolate raw — the previous `sanitizePostgrestValue`
// call mangled the `:` and `.` out of ISO timestamps and broke pagination.
const CURSOR_TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})?$/;
const CURSOR_ID_RE = /^\d+$/;

// ─── Create ─────────────────────────────────────────────────────

export async function createContent({ userId, postType, textContent, caption, media, hashtags, visibility, metadata, mentions, operation = null }) {
  const payload = {
    user_id: userId,
    verse_subaccount_id: null,
    post_type: postType === "tweet" ? "tweet" : "post",
    text_content: textContent || null,
    media: media || null,
    hashtags: hashtags || null,
    mentions: Array.isArray(mentions) ? mentions : [],
    post_location: {},
    visibility: visibility || "public",
    metadata: metadata || {},
  };

  const data = await insertOperationRow('rora_posts', payload, operation);

  return data;
}

// ─── List (cursor-paginated) ────────────────────────────────────

/**
 * Fetch Main-native content with composite cursor pagination.
 *
 * @param {Object} opts
 * @param {number}  opts.limit        - max items to return
 * @param {string}  [opts.before]     - cursor for older items (created_at|id)
 * @param {string}  [opts.since]      - cursor for newer items (created_at|id)
 * @param {number}  [opts.authorUserId] - filter by author
 * @param {string}  [opts.type]       - "post" or "tweet"
 * @returns {{ rows: Array, hasMore: boolean }}
 */
export async function listContent({ limit = 20, before, since, authorUserId, type, viewerUserId }) {
  const cap = Math.max(1, Math.min(limit, 80));

  let query = supabase
    .from("rora_posts")
    .select("id, user_id, verse_type, visibility, post_type, text_content, media, hashtags, mentions, metadata, created_at, like_count, comment_count, share_count, view_count, save_count")
    .is("verse_type", null);

  query = restrictMainPostQuery(query, await mainPostAudience(viewerUserId));

  if (authorUserId) {
    query = query.eq("user_id", authorUserId);
  }

  if (type === "post" || type === "tweet") {
    query = query.eq("post_type", type);
  }

  if (before) {
    const parsed = parseCursorRaw(before);
    if (parsed) {
      // Items older than cursor: created_at < cursorTs OR (created_at = cursorTs AND id < cursorId)
      query = query.or(`created_at.lt.${parsed.createdAt},and(created_at.eq.${parsed.createdAt},id.lt.${parsed.id})`);
    }
    query = query.order("created_at", { ascending: false }).order("id", { ascending: false });
  } else if (since) {
    const parsed = parseCursorRaw(since);
    if (parsed) {
      query = query.or(`created_at.gt.${parsed.createdAt},and(created_at.eq.${parsed.createdAt},id.gt.${parsed.id})`);
    }
    query = query.order("created_at", { ascending: true }).order("id", { ascending: true });
  } else {
    query = query.order("created_at", { ascending: false }).order("id", { ascending: false });
  }

  query = query.limit(cap + 1);

  const { data, error } = await query;
  if (error) throw error;

  const rows = data || [];
  const hasMore = rows.length > cap;
  const result = rows.slice(0, cap);

  // If "since" query, reverse to get newest-first for the consumer
  if (since) result.reverse();

  return { rows: result, hasMore };
}

// ─── Single fetch ───────────────────────────────────────────────

export async function getContentById(postId) {
  const { data, error } = await supabase
    .from("rora_posts")
    .select("id, user_id, verse_type, visibility, post_type, text_content, media, hashtags, mentions, metadata, created_at, like_count, comment_count, share_count, view_count, save_count")
    .eq("id", postId)
    .is("verse_type", null)
    .maybeSingle();

  if (error) throw error;
  return data;
}

// ─── Like toggle (uses RPC for atomicity) ───────────────────────

export async function toggleLike({ postId, userId }) {
  // Check existing like
  const { data: existing } = await supabase
    .from("rora_post_likes")
    .select("post_id")
    .eq("post_id", postId)
    .eq("user_id", userId)
    .maybeSingle();

  let liked;

  if (existing) {
    const { error: delErr } = await supabase
      .from("rora_post_likes")
      .delete()
      .eq("post_id", postId)
      .eq("user_id", userId);
    if (delErr) throw delErr;

    await supabase.rpc("adjust_post_counter", {
      p_post_id: postId,
      p_column: "like_count",
      p_delta: -1,
    });
    liked = false;
  } else {
    const { error: insErr } = await supabase
      .from("rora_post_likes")
      .insert({ post_id: postId, user_id: userId });
    if (insErr) throw insErr;

    await supabase.rpc("adjust_post_counter", {
      p_post_id: postId,
      p_column: "like_count",
      p_delta: 1,
    });
    liked = true;
  }

  const { data: updated } = await supabase
    .from("rora_posts")
    .select("like_count")
    .eq("id", postId)
    .maybeSingle();

  return { liked, like_count: updated?.like_count || 0 };
}

// ─── Interactions (comments) ────────────────────────────────────

export async function getInteractions(postId) {
  const { data, error } = await supabase
    .from("rora_comments")
    .select("id, post_id, user_id, text, parent_comment_id, created_at, edited_at")
    .eq("post_id", postId)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function createInteraction({ postId, userId, text, parentCommentId, operation = null }) {
  const data = await insertOperationRow('rora_comments', {
    post_id: postId, user_id: userId, text: String(text).trim(), parent_comment_id: parentCommentId || null,
  }, operation);
  if (data.operationReplayed) return data;

  // Increment comment_count for top-level comments
  if (!parentCommentId) {
    await supabase.rpc("adjust_post_counter", {
      p_post_id: postId,
      p_column: "comment_count",
      p_delta: 1,
    });
  }

  return data;
}

// ─── Like actors ────────────────────────────────────────────────

export async function getLikeActors(postId) {
  const { data: likeRows, error } = await supabase
    .from("rora_post_likes")
    .select("user_id, created_at")
    .eq("post_id", postId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return likeRows || [];
}

// ─── Liked-by-me batch check ────────────────────────────────────

export async function checkLikedBatch(postIds, userId) {
  if (!postIds.length || !userId) return new Set();

  const { data, error } = await supabase
    .from("rora_post_likes")
    .select("post_id")
    .eq("user_id", userId)
    .in("post_id", postIds);

  if (error) throw error;
  return new Set((data || []).map((r) => r.post_id));
}

// ─── Author batch resolution ────────────────────────────────────

export async function resolveAuthors(userIds) {
  if (!userIds.length) return { userMap: {}, profileMap: {} };

  const [{ data: users, error: uErr }, { data: profiles, error: pErr }] = await Promise.all([
    supabase.from("rora").select("id, username, name").in("id", userIds),
    supabase.from("user_profiles").select("user_id, profile_picture, privacy_settings").in("user_id", userIds),
  ]);

  if (uErr) throw uErr;
  if (pErr) throw pErr;

  const userMap = {};
  for (const u of users || []) userMap[u.id] = u;

  // Overlay the effective profile visibility onto each row's privacy_settings.
  // The authority is `rora_main_settings`; the profile row's own key is a
  // legacy fallback that is absent on every live row. Doing it here keeps
  // `buildAuthorInfo` a pure read of `privacy_settings.profileVisibility`.
  const legacyByUserId = new Map(
    (profiles || []).map((p) => [Number(p.user_id), p.privacy_settings || {}]),
  );
  const visibilityByUserId = await getEffectiveProfileVisibilityMany(
    (profiles || []).map((p) => Number(p.user_id)),
    { legacyByUserId },
  );

  const profileMap = {};
  for (const p of profiles || []) {
    profileMap[p.user_id] = {
      ...p,
      privacy_settings: {
        ...(p.privacy_settings || {}),
        ...toProfileVisibilityField(visibilityByUserId.get(Number(p.user_id))),
      },
    };
  }

  return { userMap, profileMap };
}

// ─── Mention resolution ─────────────────────────────────────────

export async function resolveUsernames(usernames) {
  if (!usernames.length) return [];
  const lowerNames = usernames.map((u) => u.toLowerCase());

  const { data, error } = await supabase
    .from("rora")
    .select("id, username")
    .in("username", lowerNames);

  if (error) throw error;
  return (data || []).map((u) => ({ userId: u.id, username: u.username }));
}

// ─── Friendship check ───────────────────────────────────────────

export async function areFriends(userIdA, userIdB) {
  const { data, error } = await supabase
    .from("friends")
    .select("friend_id")
    .eq("user_id", userIdA)
    .eq("friend_id", userIdB)
    .maybeSingle();

  if (error) return false;
  return !!data;
}

// ─── Get post with metadata (for enforcement) ──────────────────

export async function getContentWithMeta(postId) {
  const { data, error } = await supabase
    .from("rora_posts")
    .select("id, user_id, post_type, metadata, mentions, verse_type, visibility")
    .eq("id", postId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

// ─── Get post metadata (lightweight, for inbox events) ──────────

export async function getPostMeta(postId) {
  const { data, error } = await supabase
    .from("rora_posts")
    .select("user_id, post_type, verse_type")
    .eq("id", postId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

// ─── Delete (owner-only Main content) ──────────────────────────

export async function getOwnedMainContentRows(postIds, userId) {
  const ids = [...new Set((postIds || []).map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0))];
  if (!ids.length) return [];

  const { data, error } = await supabase
    .from("rora_posts")
    .select("id, user_id, post_type, verse_type, metadata, media")
    .in("id", ids)
    .eq("user_id", userId)
    .is("verse_type", null);

  if (error) throw error;

  const rowMap = new Map((data || []).map((row) => [Number(row.id), row]));
  return ids.map((id) => rowMap.get(id)).filter(Boolean);
}

export async function deleteOwnedMainContent(postIds, userId) {
  const rows = await getOwnedMainContentRows(postIds, userId);
  const ids = [...new Set((postIds || []).map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0))];
  if (!ids.length) return [];
  if (rows.length !== ids.length) return null;

  const stringIds = ids.map((id) => String(id));

  const { error: savedError } = await supabase
    .from("saved_content")
    .delete()
    .in("content_id", stringIds)
    .in("content_type", ["main_post", "main_tweet"]);
  if (savedError) throw savedError;

  const { error: likesError } = await supabase
    .from("rora_post_likes")
    .delete()
    .in("post_id", ids);
  if (likesError) throw likesError;

  const { error: commentsError } = await supabase
    .from("rora_comments")
    .delete()
    .in("post_id", ids);
  if (commentsError) throw commentsError;

  const { data: deletedRows, error: postsError } = await supabase
    .from("rora_posts")
    .delete()
    .in("id", ids)
    .eq("user_id", userId)
    .is("verse_type", null)
    .select("id, post_type, metadata, media");
  if (postsError) throw postsError;

  if ((deletedRows || []).length !== ids.length) {
    throw new Error("Main content delete count mismatch");
  }

  const deletedMap = new Map((deletedRows || []).map((row) => [Number(row.id), row]));
  return ids.map((id) => deletedMap.get(id)).filter(Boolean);
}

// ─── Internal ───────────────────────────────────────────────────

export function parseCursorRaw(cursor) {
  if (!cursor || typeof cursor !== "string") return null;
  const sep = cursor.lastIndexOf("|");
  if (sep < 0) return null;
  const createdAt = cursor.slice(0, sep);
  const id = cursor.slice(sep + 1);
  if (!CURSOR_TS_RE.test(createdAt) || !CURSOR_ID_RE.test(id)) return null;
  return { createdAt, id };
}
