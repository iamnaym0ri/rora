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

export async function getInteractionsForPost(postId) {
  const { data, error } = await supabase.rpc(
    "get_interactions_for_post",
    { p_post_id: postId }
  );

  if (error) throw error;

  // keep frontend contract intact
  return data.map(comment => ({
    ...comment,
    user: comment.user_profile,
    user_profile: undefined
  }));
}

export async function createInteraction({ postId, userId, text, parent_comment_id }) {
  const { data, error } = await supabase.rpc("create_interaction", {
    p_post_id: postId,
    p_user_id: userId,
    p_text: text,
    p_parent_comment_id: parent_comment_id
  });

  if (error) throw error;

  return {
    ...data[0],
    user: data[0].user_profile,
    user_profile: undefined
  };
}

export async function toggleLike({ postId, userId }) {
  const { data, error } = await supabase.rpc("toggle_like", {
    p_post_id: postId,
    p_user_id: userId
  });

  if (error) throw error;

  return data[0];
}