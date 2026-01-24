import { supabase } from "./db.js";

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
