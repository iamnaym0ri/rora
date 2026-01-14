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

export async function updateAccSettingsForSubAccId(subAccId, nextAccSettings) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .update({ acc_settings: nextAccSettings })
    .eq("id", subAccId)
    .select("*")
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function createDmThreadRow({ verseType, isGroup, title, createdBySubAccId }) {
  const { data, error } = await supabase
    .from("dm_threads")
    .insert({
      verse_type: verseType,
      is_group: !!isGroup,
      title: title || null,
      created_by_subaccount_id: createdBySubAccId,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function addDmMembers({ threadId, subAccIds }) {
  const rows = (subAccIds || []).map((id) => ({
    thread_id: threadId,
    subaccount_id: id,
  }));

  const { error } = await supabase.from("dm_members").insert(rows);
  if (error) throw error;
  return true;
}

export async function getDmMemberThreadIds({ subAccId }) {
  const { data, error } = await supabase
    .from("dm_members")
    .select("thread_id")
    .eq("subaccount_id", subAccId);

  if (error) throw error;
  return (data || []).map((r) => r.thread_id);
}

export async function getDmThreadsByIds({ threadIds, verseType }) {
  if (!threadIds?.length) return [];

  const { data, error } = await supabase
    .from("dm_threads")
    .select("*")
    .in("id", threadIds)
    .eq("verse_type", verseType)
    .order("updated_at", { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function isSubAccMemberOfThread({ threadId, subAccId }) {
  const { data, error } = await supabase
    .from("dm_members")
    .select("thread_id")
    .eq("thread_id", threadId)
    .eq("subaccount_id", subAccId)
    .maybeSingle();

  if (error) throw error;
  return !!data;
}

export async function getDmMessages({ threadId, limit = 50, before }) {
  let q = supabase
    .from("dm_messages")
    .select("*")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (before) q = q.lt("created_at", before);

  const { data, error } = await q;
  if (error) throw error;

  return data || [];
}

export async function insertDmMessage({
  threadId,
  senderSubAccId,
  content,
  mediaUrl,
  mediaType,
  replyToMessageId,
}) {
  const { data, error } = await supabase
    .from("dm_messages")
    .insert({
      thread_id: threadId,
      sender_subaccount_id: senderSubAccId,
      content: content ?? null,
      media_url: mediaUrl ?? null,
      media_type: mediaType ?? null,
      reply_to_message_id: replyToMessageId ?? null,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function touchDmThread({ threadId, lastMessageText, lastSenderSubAccId }) {
  const { data, error } = await supabase
    .from("dm_threads")
    .update({
      updated_at: new Date().toISOString(),
      last_message_text: lastMessageText ?? null,
      last_message_at: new Date().toISOString(),
      last_sender_subaccount_id: lastSenderSubAccId ?? null,
    })
    .eq("id", threadId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function searchSubAccounts({ verseType, query, limit = 8 }) {
  const q = String(query || "").trim();
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("id, versetype, profiledata, acc_settings")
    .eq("versetype", verseType)
    .or(
      [
        `profiledata->>username.ilike.%${q}%`,
        `profiledata->>name.ilike.%${q}%`,
      ].join(",")
    )
    .limit(limit);

  if (error) throw error;
  return data || [];
}

export async function fetchSubAccountById({ subAccId }) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("*")
    .eq("id", subAccId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function updateAccSettingsForUserVerse(userId, verseType, accSettings) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .update({ acc_settings: accSettings })
    .eq("user_id", userId)
    .eq("versetype", verseType)
    .select("*")
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function updateAccSettingsForSubAccId(subAccId, accSettings) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .update({ acc_settings: accSettings })
    .eq("id", subAccId)
    .select("*")
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function findDirectDmThreadIdBetweenRpc({ verseType, meSubAccId, targetSubAccId }) {
  if (!verseType || !meSubAccId || !targetSubAccId) return null;

  const { data, error } = await supabase.rpc("find_direct_dm_thread_id", {
    p_verse_type: verseType,
    p_me_subaccount_id: Number(meSubAccId),     // or BigInt -> Number if safe in your range
    p_target_subaccount_id: Number(targetSubAccId),
  });

  if (error) throw error;

  return data || null; // `data` is a text thread id or null
}
