import { supabase } from "../shared/db.js";
import * as sharedModels from "../shared/sharedModels.js";

export async function fetchVersePayload(verseId) {
  const { data, error } = await supabase
    .from("verses")
    .select("payload")
    .eq("verse_id", verseId)
    .single();

  if (error) throw error;
  return data.payload;
}

export async function fetchSubAccountUser(userId, verseType) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("*")
    .eq("user_id", userId)
    .eq("versetype", verseType)
    .maybeSingle(); // better than .single() if it might not exist yet

  if (error) throw error;
  return data; // null if none
}

export async function resolveVerseIdByName(verseName) {
  const { data, error } = await supabase
    .from("verses")
    .select("verse_id")
    .eq("payload->>id", verseName)
    .single();

  if (error) {
    console.error("resolveVerseIdByName error:", error);
    throw error;
  }

  return data.verse_id;
}

export async function upload(media, hashtags, tweet, type, userId) {
  return await sharedModels.upload(media, hashtags, tweet, type, userId);
}

export async function getVersePostsForSubaccount(userId, verseSubaccountId) {
  const { data, error } = await supabase.rpc(
    "all_verse_posts_with_users_and_likes",
    {
      p_user_id: userId,
      p_verse_subaccount_id: verseSubaccountId
    }
  );

  if (error) throw error;
  return data;
}

export async function getInteractionsForPost(postId) {
  return await sharedModels.getInteractionsForPost(postId);
}

export async function createInteraction({ postId, userId, text, parent_comment_id }) {
  return await sharedModels.createInteraction({ postId, userId, text, parent_comment_id });
}

export async function toggleLike({ postId, userId }) {
  return await sharedModels.toggleLike({ postId, userId });
}

export async function updateAccSettingsForUserVerse(userId, verseType, nextAccSettings) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .update({ acc_settings: nextAccSettings })
    .eq("user_id", userId)
    .eq("versetype", verseType)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}