import { supabase } from "./db.js";
import { moderateSharedContent } from "../moderationArch/moderationHooks.js";
import { logger } from "./logger.js";

export async function upload(media, hashtags, tweet, type, userId) {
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
          metadata: {}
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
          metadata: {}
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

export async function getInteractionsForPost({ postId, scope = null, verseType = null, verseId = null }) {
  const { data, error } = await supabase.rpc("get_interactions_for_post", {
    p_post_id: postId,
    p_scope: scope,
    p_verse_type: verseType,
    p_verse_id: verseId,
  });

  if (error) throw error;

  return (data || []).map(({ user_profile, ...rest }) => ({
    ...rest,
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
    }, { originArch: verseType ? "verse" : "main" }).catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));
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
  metadata
}) {
  const { data, error } = await supabase.rpc("create_verse_post", {
    p_user_id: userId,
    p_verse_subaccount_id: verseSubaccountId,
    p_verse_type: verseType,
    p_verse_id: verseId,
    p_caption: caption,
    p_media: media,
    p_hashtags: hashtags,
    p_visibility: visibility,
    p_metadata: metadata
  });

  if (error) throw error;

  // ── Write-time moderation for verse post ──
  if (data) {
    const row = Array.isArray(data) ? data[0] : data;
    if (row?.id) {
      moderateSharedContent("verse_post", {
        ...row,
        user_id: userId,
        verse_type: verseType,
        verse_subaccount_id: verseSubaccountId,
        text_content: caption,
        media,
      }).catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));
    }
  }

  return data; // return row or {id}
}

export async function updateVersePost({
  userId,
  postId,
  caption,
  media,
  hashtags,
  visibility,
  metadata
}) {
  const { data, error } = await supabase.rpc("update_verse_post", {
    p_user_id: userId,
    p_post_id: postId,
    p_caption: caption,
    p_media: media,
    p_hashtags: hashtags,
    p_visibility: visibility,
    p_metadata: metadata
  });

  if (error) throw error;

  // Fire-and-forget write-time moderation
  const row = Array.isArray(data) ? data[0] : data;
  if (row?.id) {
    moderateSharedContent("verse_post", row).catch((err) =>
      logger.error({ err, context: "moderationHook" }, "Moderation hook failed")
    );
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
  return data?.[0] || { viewed: false, view_count: 0 };
}
