import { commitTextPost } from '../verseArch/recipes/textPostOperation.js';
import { mainPostAudience, restrictMainPostQuery } from "../roraArch/contracts/mainPostAudience.js";
import { supabase } from "./db.js";
import { notePostPublication } from "../verseArch/health/healthSignalRecorder.js";
import { moderateSharedContent } from "../moderationArch/moderationHooks.js";
import { logger } from "./logger.js";
import { insertOperationRow } from "../roraArch/reliability/operationIdentity.js";
import { signalVersePostStats } from "../realtimeArch/verseStatsSignal.js";
// PHASE 5b — content lifecycle observation, on the SAME fire-and-forget seam
// the write-time moderation hook already uses. `create_verse_post` /
// `update_verse_post` are the canonical post writers for every recipe that
// stores content as a post (Reader works, Showcase works, Discovery Loop media
// posts, Collection Atlas entries), so one pair of call sites covers four
// recipes without any of them being named here.
import {
  CONTENT_CHANGE,
  CONTENT_KIND,
  observeContentChange,
} from "../verseArch/operationalTelemetry/contentEventEmitter.js";

// A self-Verse post carries the numeric Verse id in `rora_posts.verse_id`;
// a predefined-Verse post carries the verse TYPE there instead. Only the first
// is Command-Panel-scoped, so only the first is observed — a predefined Verse
// has no recipe instance and Phase 3 requires one on every event.
function selfVerseIdFrom(...candidates) {
  for (const candidate of candidates) {
    if (candidate == null) continue;
    const text = String(candidate).trim();
    if (!/^[0-9]+$/.test(text)) continue;
    const numeric = Number(text);
    if (Number.isFinite(numeric) && numeric > 0) return numeric;
  }
  return null;
}

// `metadata` carries the publication gate's block for a held post; the insert
// trigger materialises the hold in the same transaction as the row.
export async function upload(media, hashtags, tweet, type, userId, metadata = {}) {
  const storedMetadata = metadata && typeof metadata === "object" ? metadata : {};
  const payload =
    type === "post"
      ? {
          user_id: userId,
          verse_subaccount_id: null,
          post_type: "post",
          text_content: null,
          media,
          hashtags,
          mentions: [],
          post_location: {},
          visibility: "public",
          metadata: storedMetadata
        }
      : {
          user_id: userId,
          verse_subaccount_id: null,
          post_type: "tweet",
          text_content: tweet,
          media: null,
          hashtags: null,
          mentions: [],
          post_location: {},
          visibility: "public",
          metadata: storedMetadata
        };

  const { data, error } = await supabase
    .from("rora_posts")
    .insert(payload)
    .select()
    .single();

  if (error) throw error;

  if (data?.id) {
    moderateSharedContent("main_post", data).catch((err) =>
      logger.error({ err, context: "moderationHook" }, "Moderation hook failed")
    );
  }

  return data;
}

export async function allPostsWithUsersAndLikes(userId) {
  const { data, error } = await supabase.rpc(
    "all_posts_with_users_and_likes",
    { p_user_id: userId }
  );

  if (error) throw error;

  return data.map(post => ({
    ...post,
    user: post.user_profile,
    user_profile: undefined
  }));
}

// Paginated replacement for the unbounded allPostsWithUsersAndLikes.
// Uses composite cursor (created_at|id) for stable keyset pagination.
export async function allPostsWithUsersAndLikesPaginated(userId, { cursor = null, limit = 20 } = {}) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 50));

  let query = supabase
    .from("rora_posts")
    .select("*")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(safeLimit + 1); // fetch one extra to detect next page

  query = restrictMainPostQuery(query, await mainPostAudience(userId), { includeVerse: true });

  // Apply cursor filter: posts older than cursor position
  if (cursor) {
    const sepIdx = cursor.lastIndexOf("|");
    if (sepIdx > 0) {
      const cursorDate = cursor.slice(0, sepIdx);
      const cursorId = Number(cursor.slice(sepIdx + 1));
      if (cursorDate && Number.isFinite(cursorId)) {
        // Keyset condition: (created_at < cursorDate) OR (created_at = cursorDate AND id < cursorId)
        query = query.or(
          `created_at.lt.${cursorDate},and(created_at.eq.${cursorDate},id.lt.${cursorId})`
        );
      }
    }
  }

  const { data: posts, error } = await query;
  if (error) throw error;

  const hasMore = (posts || []).length > safeLimit;
  const page = hasMore ? posts.slice(0, safeLimit) : (posts || []);

  // Compute nextCursor from last item in the page
  let nextCursor = null;
  if (hasMore && page.length > 0) {
    const last = page[page.length - 1];
    nextCursor = `${last.created_at}|${last.id}`;
  }

  if (page.length === 0) {
    return { posts: [], nextCursor: null };
  }

  // Collect unique user IDs to fetch profiles and like status in batch
  const userIds = [...new Set(
    page.map((p) => Number(p.user_id)).filter((id) => Number.isFinite(id))
  )];
  const postIds = page.map((p) => p.id);

  const [profilesResult, usersResult, likesResult, likeCountsResult] = await Promise.all([
    supabase
      .from("user_profiles")
      .select("user_id, profile_picture, bio")
      .in("user_id", userIds),
    supabase.from("rora").select("id, username, name").in("id", userIds),
    userId
      ? supabase
          .from("rora_post_likes")
          .select("post_id")
          .eq("user_id", userId)
          .in("post_id", postIds)
      : Promise.resolve({ data: [] }),
    supabase
      .from("rora_post_likes")
      .select("post_id")
      .in("post_id", postIds),
  ]);

  if (profilesResult.error) throw profilesResult.error;
  if (usersResult.error) throw usersResult.error;
  if (likesResult.error) throw likesResult.error;
  if (likeCountsResult.error) throw likeCountsResult.error;

  const users = new Map((usersResult.data || []).map(u => [Number(u.id), u]));
  const profileMap = Object.fromEntries(
    (profilesResult.data || []).map(p => [Number(p.user_id), { ...p, username: users.get(Number(p.user_id))?.username, name: users.get(Number(p.user_id))?.name }])
  );
  const likedPostIds = new Set(
    (likesResult.data || []).map((r) => r.post_id)
  );

  // Count likes per post
  const likeCountMap = {};
  for (const row of likeCountsResult.data || []) {
    likeCountMap[row.post_id] = (likeCountMap[row.post_id] || 0) + 1;
  }

  const enriched = page.map((post) => ({
    ...post,
    user: profileMap[Number(post.user_id)] || null,
    liked_by_user: likedPostIds.has(post.id),
    like_count: likeCountMap[post.id] || 0,
  }));

  return { posts: enriched, nextCursor };
}

export async function getInteractionsForPost({ postId, scope = null, verseType = null, verseId = null }) {
  const { data, error } = await supabase.rpc("get_interactions_for_post", {
    p_post_id: postId,
    p_scope: scope,
    p_verse_type: verseType,
    p_verse_id: verseId,
  });

  if (error) throw error;

  const rows = data || [];
  const ids = rows.map((row) => row.id).filter(Boolean);
  let editedById = new Map();
  if (ids.length) {
    const { data: editRows, error: editError } = await supabase
      .from("rora_comments")
      .select("id, edited_at")
      .in("id", ids);
    if (editError) throw editError;
    editedById = new Map((editRows || []).map((row) => [String(row.id), row.edited_at || null]));
  }

  return rows.map(({ user_profile, ...rest }) => ({
    ...rest,
    edited_at: editedById.get(String(rest.id)) || null,
    editedAt: editedById.get(String(rest.id)) || null,
    user: user_profile,
  }));
}

export async function createInteraction({ postId, userId, text, parent_comment_id, scope = null, verseType = null, verseId = null }) {
  const { data, error } = await supabase.rpc("create_interaction", {
    p_post_id: postId,
    p_user_id: userId,
    p_text: text,
    p_parent_comment_id: parent_comment_id,
    p_scope: scope,
    p_verse_type: verseType,
    p_verse_id: verseId,
  });

  if (error) throw error;

  const row = (data || [])[0];
  if (!row) return null;

  // ── Write-time moderation for comment/interaction ──
  if (row.id) {
    moderateSharedContent("comment", {
      ...row,
      user_id: userId,
      post_id: postId,
      text: text,
      verse_id: verseId ?? row?.verse_id ?? null,
    }, {
      originArch: verseType ? "verse" : "main",
      verseType,
      verseId,
    }).catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));
  }

  const { user_profile, ...rest } = row;
  return { ...rest, user: user_profile };
}


export async function toggleLike({ postId, userId }) {
  const { data, error } = await supabase.rpc("toggle_like", {
    p_post_id: postId,
    p_user_id: userId
  });

  if (error) throw error;

  return data[0];
}

export async function getLikeActorsForPost({ postId }) {
  const { data: likeRows, error: likeErr } = await supabase
    .from("rora_post_likes")
    .select("user_id, created_at")
    .eq("post_id", postId)
    .order("created_at", { ascending: false });

  if (likeErr) throw likeErr;

  const userIds = [...new Set(
    (likeRows || [])
      .map((row) => Number(row?.user_id))
      .filter((id) => Number.isFinite(id))
  )];

  if (userIds.length === 0) return [];

  const [{ data: users, error: usersErr }, { data: profiles, error: profilesErr }] = await Promise.all([
    supabase
      .from("rora")
      .select("id, username, name")
      .in("id", userIds),
    supabase
      .from("user_profiles")
      .select("user_id, profile_picture")
      .in("user_id", userIds),
  ]);

  if (usersErr) throw usersErr;
  if (profilesErr) throw profilesErr;

  const userMap = Object.fromEntries((users || []).map((row) => [Number(row.id), row]));
  const profileMap = Object.fromEntries((profiles || []).map((row) => [Number(row.user_id), row]));

  return (likeRows || [])
    .map((row) => {
      const uid = Number(row?.user_id);
      if (!Number.isFinite(uid)) return null;
      const user = userMap[uid];
      if (!user) return null;
      const profile = profileMap[uid] || {};
      return {
        userId: uid,
        username: String(user.username || "user"),
        displayName: String(user.name || user.username || "user"),
        profilePicture: profile.profile_picture || "",
        profileVisibility: "public",
        likedAt: row?.created_at || null,
      };
    })
    .filter(Boolean);
}

export async function createVersePost({
  userId,
  verseSubaccountId,
  verseType,
  verseId,
  caption,
  media,
  hashtags,
  visibility,
  metadata,
  // Verse System V2 — Feed V2 semantic fields (all optional; the RPC defaults
  // to image_dominant/masonry/gallery to match existing Aesthetics behavior).
  contentFamily = null,
  layoutFamily = null,
  focusMode = null,
  compositionMode = null,
  videoDurationClass = null,
  // VERSE-B6 SR6-01: a keyed create (a B5 operation, kind `main_post`). The row
  // is written directly with `client_operation_id`/`client_request_hash`, so the
  // live `record_client_operation` trigger records its receipt in the SAME
  // transaction under the receipts primary key (user_id, kind, operation_id).
  // An original and a retry therefore resolve to one row: whichever commits
  // second fails on that key and `insertOperationRow` reads back the committed
  // row (`operationReplayed`). Without an operation, the RPC path is unchanged.
  operation = null,
  textOperation = null,
}) {
  if (operation || textOperation) {
    const blank = (value) => (value === undefined || value === null || value === "" ? null : value);
    // The exact mapping `create_verse_post` performs (live definition, read
    // 2026-10-21); `updated_at` keeps its column default, as the RPC's now().
    const payload = {
      user_id: userId,
      verse_subaccount_id: verseSubaccountId,
      scope: "verse",
      verse_type: blank(verseType) ?? "aesthetics",
      verse_id: blank(verseId == null ? null : String(verseId)) ?? "aesthetics",
      post_type: "post",
      text_content: blank(caption),
      media: media ?? [],
      hashtags: hashtags ?? [],
      visibility: blank(visibility) ?? "public",
      metadata: metadata ?? {},
      content_family: blank(contentFamily) ?? "image_dominant",
      layout_family: blank(layoutFamily) ?? "masonry",
      focus_mode: blank(focusMode) ?? "gallery",
      composition_mode: blank(compositionMode),
      video_duration_class: blank(videoDurationClass),
    };
    const row = textOperation ? await commitTextPost(textOperation, payload)
      : await insertOperationRow("rora_posts", payload, operation);
    // The other request committed this operation: its side effects already ran.
    if (row?.operationReplayed) return row;
    return afterVersePostCreated(row, { userId, verseSubaccountId, verseType, verseId, caption, media, visibility, metadata });
  }
  const { data, error } = await supabase.rpc("create_verse_post", {
    p_user_id: userId,
    p_verse_subaccount_id: verseSubaccountId,
    p_verse_type: verseType,
    p_verse_id: verseId,
    p_caption: caption,
    p_media: media,
    p_hashtags: hashtags,
    p_visibility: visibility,
    p_metadata: metadata,
    p_content_family: contentFamily,
    p_layout_family: layoutFamily,
    p_focus_mode: focusMode,
    p_composition_mode: compositionMode,
    p_video_duration_class: videoDurationClass,
  });

  if (error) throw error;
  if (data) afterVersePostCreated(Array.isArray(data) ? data[0] : data,
    { userId, verseSubaccountId, verseType, verseId, caption, media, visibility, metadata });
  return data; // return row or {id}
}

// Side effects of a FIRST commit (never of a replay): write-time moderation,
// the content observation and Track A first publication.
function afterVersePostCreated(row, { userId, verseSubaccountId, verseType, verseId, caption, media, visibility, metadata }) {
  if (row?.id) {
    moderateSharedContent("verse_post", {
      ...row,
      user_id: userId,
      verse_type: verseType,
      verse_id: verseId,
      verse_subaccount_id: verseSubaccountId,
      text_content: caption,
      media,
    }, {
      originArch: "verse",
      verseType,
      verseId,
    }).catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));

    observeContentChange({
      verseId: selfVerseIdFrom(verseId, row.verse_id),
      contentKind: CONTENT_KIND.POST,
      contentId: String(row.id),
      change: CONTENT_CHANGE.CREATED,
      actorUserId: userId,
      actorSubaccountId: verseSubaccountId,
      hasMedia: Array.isArray(media) ? media.length > 0 : media != null,
      visibility: visibility || row.visibility || null,
      recipeInstanceId: row.recipe_instance_id || null,
    });

    // Track A / A2c — first publication. This is the seam BOTH Reader and
    // Showcase creation pass through. It records nothing for a private row
    // or for an A2a scaffold container: row creation is not publication.
    void notePostPublication({
      verseId: selfVerseIdFrom(verseId, row.verse_id),
      postId: row.id,
      userId,
      metadata,
      visibility: visibility || row.visibility || null,
      recipeKey: row.recipe_key || null,
      recipeInstanceId: row.recipe_instance_id || null,
      publishedAt: row.created_at ? new Date(row.created_at).toISOString() : null,
    });
  }

  return row;
}

export async function updateVersePost({
  userId,
  postId,
  verseType,
  verseId,
  caption,
  media,
  hashtags,
  visibility,
  metadata,
  // Verse System V2 — Feed V2 semantic fields (optional; null leaves the
  // existing column value untouched).
  contentFamily = null,
  layoutFamily = null,
  focusMode = null,
  compositionMode = null,
  videoDurationClass = null,
}) {
  const { data, error } = await supabase.rpc("update_verse_post", {
    p_user_id: userId,
    p_post_id: postId,
    p_caption: caption,
    p_media: media,
    p_hashtags: hashtags,
    p_visibility: visibility,
    p_metadata: metadata,
    p_content_family: contentFamily,
    p_layout_family: layoutFamily,
    p_focus_mode: focusMode,
    p_composition_mode: compositionMode,
    p_video_duration_class: videoDurationClass,
  });

  if (error) throw error;

  // Fire-and-forget write-time moderation
  const row = Array.isArray(data) ? data[0] : data;
  if (row?.id) {
    moderateSharedContent("verse_post", {
      ...row,
      verse_type: verseType || row?.verse_type || null,
      verse_id: verseId ?? row?.verse_id ?? null,
    }, {
      originArch: "verse",
      verseType: verseType || row?.verse_type || null,
      verseId: verseId ?? row?.verse_id ?? null,
    }).catch((err) =>
      logger.error({ err, context: "moderationHook" }, "Moderation hook failed")
    );

    // An update event says "this item changed; look at it again". It
    // deliberately does NOT claim WHAT changed: `rora_posts` mutates in place
    // with no revision history, so nothing could compute a diff without storing
    // the previous content, and storing content is exactly what §4.1 rejected.
    // The "posted clean, edited dirty" case is why this exists at all — a
    // consumer that only ever saw creation is trivially defeated.
    observeContentChange({
      verseId: selfVerseIdFrom(verseId, row.verse_id),
      contentKind: CONTENT_KIND.POST,
      contentId: String(row.id),
      change: CONTENT_CHANGE.UPDATED,
      actorUserId: userId,
      actorSubaccountId: row.verse_subaccount_id ?? null,
      hasMedia: Array.isArray(media) ? media.length > 0 : media != null,
      visibility: visibility || row.visibility || null,
      recipeInstanceId: row.recipe_instance_id || null,
    });
  }

  return data;
}

export async function getVersePost({ userId, postId }) {
  const { data, error } = await supabase.rpc("get_verse_post", {
    p_user_id: userId,
    p_post_id: postId
  });

  if (error) throw error;
  return data;
}

export async function recordPostView({ postId, userId }) {
  const { data, error } = await supabase.rpc("record_post_view", {
    p_post_id: Number(postId),
    p_user_id: Number(userId),
  });

  if (error) throw error;
  // REFINEMENT List 02 S1: a counted view moves the post's view count.
  if (data?.[0]?.viewed === true) signalVersePostStats(postId);
  return data?.[0] || { viewed: false, view_count: 0 };
}
