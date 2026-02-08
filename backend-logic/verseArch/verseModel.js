import { supabase } from "../shared/db.js";
import * as sharedModels from "../shared/sharedModels.js";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(x) {
  return UUID_RE.test(String(x || "").trim());
}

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

export async function toggleLike({ postId, userId }) {
  return await sharedModels.toggleLike({
    postId: String(postId),
    userId: String(userId),
  });
}

export async function hasUserLikedPost(postId, userId) {
  const { data, error } = await supabase
    .from("rora_post_likes")
    .select("post_id")
    .eq("post_id", postId)
    .eq("user_id", userId)
    .limit(1);

  if (error) throw error;
  return Array.isArray(data) && data.length > 0;
}

export async function getInteractionsForPost({ postId, scope = "verse", verseType = null, verseId = null }) {
  return sharedModels.getInteractionsForPost({ postId: String(postId), scope, verseType, verseId });
}

export async function createInteraction({ postId, userId, text, parent_comment_id, scope = "verse", verseType = null, verseId = null }) {
  return sharedModels.createInteraction({
    postId: String(postId),
    userId: String(userId),
    text,
    parent_comment_id: parent_comment_id == null ? null : String(parent_comment_id),
    scope,
    verseType,
    verseId,
  });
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

export async function updateAccSettingsForSubAccId(subAccId, accSettings) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .update({ acc_settings: accSettings })
    .eq("id", subAccId)
    .select("*")
    .single(); // <- important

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

export async function getDmThreadsByIds({ threadIds, verseType, selfSubAccId }) {
  if (!threadIds?.length) return [];

  // 1) threads
  const { data: threads, error: tErr } = await supabase
    .from("dm_threads")
    .select("*")
    .in("id", threadIds)
    .eq("verse_type", verseType)
    .order("updated_at", { ascending: false });

  if (tErr) throw tErr;
  if (!threads?.length) return [];

  // 2) members for those threads
  const { data: members, error: mErr } = await supabase
    .from("dm_members")
    .select("thread_id, subaccount_id")
    .in("thread_id", threadIds);

  if (mErr) throw mErr;

  // 3) For each thread, pick "other" participant (first non-self). Group threads can have many.
  const otherIds = new Set();
  const othersByThread = new Map();

  for (const r of members || []) {
    if (r.subaccount_id === selfSubAccId) continue;
    if (!othersByThread.has(r.thread_id)) othersByThread.set(r.thread_id, []);
    othersByThread.get(r.thread_id).push(r.subaccount_id);
    otherIds.add(r.subaccount_id);
  }

  // 4) Fetch other subaccounts profiles
  let otherSubs = [];
  if (otherIds.size) {
    const { data: subs, error: sErr } = await supabase
      .from("verse_sub_accounts")
      .select("id, profiledata")
      .in("id", Array.from(otherIds));

    if (sErr) throw sErr;
    otherSubs = subs || [];
  }

  const subById = new Map(otherSubs.map((s) => [s.id, s]));

  // 5) Attach `other` (for 1:1) + `others` (for later group UI if you want)
  return (threads || []).map((t) => {
    const ids = othersByThread.get(t.id) || [];
    const others = ids.map((id) => subById.get(id)).filter(Boolean);

    return {
      ...t,
      other: others[0] || null,     // 1:1 convenience
      others: others || [],         // optional (groups)
    };
  });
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
    .select(`
      id,
      thread_id,
      sender_subaccount_id,
      content,
      media_url,
      media_type,
      reply_to_message_id,
      created_at,
      sender:verse_sub_accounts!dm_messages_sender_subaccount_id_fkey (
        id,
        profiledata
      )
    `)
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

export async function searchSubAccounts({ verseType, query, limit = 8, excludeUserId }) {
  const qRaw = String(query || "").trim();
  const q = qRaw.replace(/[%_,]/g, ""); 

  if (!q) return [];

  let qb = supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, profiledata, acc_settings")
    .eq("versetype", verseType);

  if (excludeUserId) qb = qb.neq("user_id", excludeUserId);

  const { data, error } = await qb
    .or(
      [
        `profiledata->>username.ilike.${q}%`,
        `profiledata->>name.ilike.${q}%`,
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

export async function getRoomMessages({ verseType, channelKey, limit = 50, before }) {
  let q = supabase
    .from("verse_chat_messages")
    .select(`
      id,
      verse_type,
      channel_key,
      sender_subaccount_id,
      content,
      reply_to_message_id,
      media_url,
      media_type,
      created_at,
      sender:verse_sub_accounts!verse_chat_messages_sender_subaccount_id_fkey (
        id,
        profiledata
      )
    `)
    .eq("verse_type", verseType)
    .eq("channel_key", channelKey)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (before) q = q.lt("created_at", before);

  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

export async function sendRoomMessage({ verseType, channelKey, senderSubAccId, content, replyToId = null }) {
  const { data, error } = await supabase
    .from("verse_chat_messages")
    .insert([{
      verse_type: verseType,
      channel_key: channelKey,
      sender_subaccount_id: senderSubAccId,
      content,
      reply_to_message_id: replyToId,
    }])
    .select(`
      id, verse_type, channel_key, sender_subaccount_id, content, reply_to_message_id, created_at,
      sender:verse_sub_accounts!verse_chat_messages_sender_subaccount_id_fkey (id, profiledata)
    `)
    .single();

  if (error) throw error;
  return data;
}

export async function upsertChatPresence({ verseType, channelKey, subAccId }) {
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("verse_chat_presence")
    .upsert(
      [
        {
          verse_type: verseType,
          channel_key: channelKey,
          subaccount_id: subAccId,
          last_seen_at: now,
        },
      ],
      { onConflict: "verse_type,channel_key,subaccount_id" }
    )
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function getActiveChatMembers({ verseType, channelKey, windowSec = 60, limit = 50 }) {
  const cutoff = new Date(Date.now() - windowSec * 1000).toISOString();

  const { data: pres, error } = await supabase
    .from("verse_chat_presence")
    .select("subaccount_id,last_seen_at")
    .eq("verse_type", verseType)
    .eq("channel_key", channelKey)
    .gte("last_seen_at", cutoff)
    .order("last_seen_at", { ascending: false })
    .limit(limit);

  if (error) throw error;

  const ids = (pres || []).map((p) => p.subaccount_id);
  if (!ids.length) return [];

  const { data: subs, error: err2 } = await supabase
    .from("verse_sub_accounts")
    .select("id, versetype, profiledata, acc_settings")
    .in("id", ids);

  if (err2) throw err2;

  const byId = new Map((subs || []).map((s) => [s.id, s]));
  return (pres || [])
    .map((p) => {
      const s = byId.get(p.subaccount_id);
      return s ? { ...s, last_seen_at: p.last_seen_at } : null;
    })
    .filter(Boolean);
}

export async function getFeedUserProfile(subAccId, verseType) {
  const { data, error } = await supabase
    .from("verse_feed_user_profiles")
    .select("*")
    .eq("subaccount_id", subAccId)
    .eq("verse_type", verseType)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function upsertFeedUserProfile({ subAccId, verseType, tasteVec }) {
  const { data, error } = await supabase
    .from("verse_feed_user_profiles")
    .upsert(
      {
        subaccount_id: subAccId,
        verse_type: verseType,
        taste_vec: tasteVec,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "subaccount_id,verse_type" }
    )
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function getFeedPostFeatures(postIds, verseType) {
  if (!postIds?.length) return [];
  const { data, error } = await supabase
    .from("verse_feed_post_features")
    .select("*")
    .eq("verse_type", verseType)
    .in("post_id", postIds);

  if (error) throw error;
  return data || [];
}

export async function upsertFeedPostFeatures({ postId, verseType, aestheticVec, topAesthetics }) {
  const patch = {
    post_id: postId,
    verse_type: verseType,
    updated_at: new Date().toISOString(),
  };

  if (aestheticVec !== undefined) patch.aesthetic_vec = aestheticVec;
  if (topAesthetics !== undefined) patch.top_aesthetics = topAesthetics;

  const { data, error } = await supabase
    .from("verse_feed_post_features")
    .upsert(patch, { onConflict: "post_id,verse_type" })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function insertFeedEvent({ subAccId, verseType, postId, sessionId, eventType, weight, meta }) {
  const { data, error } = await supabase
    .from("verse_feed_events")
    .insert({
      subaccount_id: subAccId,
      verse_type: verseType,
      post_id: postId,
      session_id: sessionId || null,
      event_type: eventType,
      weight: weight ?? 1,
      meta: meta || {},
    })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function listSearchHistory(subAccId, verseType, limit = 30) {
  const { data, error } = await supabase
    .from("verse_search_history")
    .select("id, query_text, use_count, last_used_at, created_at, meta")
    .eq("sub_acc_id", subAccId)
    .eq("verse_type", verseType)
    .order("last_used_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

export async function findSearchHistoryByNorm(subAccId, verseType, queryNorm) {
  const { data, error } = await supabase
    .from("verse_search_history")
    .select("*")
    .eq("sub_acc_id", subAccId)
    .eq("verse_type", verseType)
    .eq("query_norm", queryNorm)
    .maybeSingle();

  if (error) throw error;
  return data; // null if not found
}

export async function insertSearchHistoryEntry(row) {
  const { data, error } = await supabase
    .from("verse_search_history")
    .insert(row)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function updateSearchHistoryEntry(id, patch) {
  const { data, error } = await supabase
    .from("verse_search_history")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function deleteSearchHistoryEntry(id, subAccId, verseType) {
  const { error } = await supabase
    .from("verse_search_history")
    .delete()
    .eq("id", id)
    .eq("sub_acc_id", subAccId)
    .eq("verse_type", verseType);

  if (error) throw error;
  return true;
}

export async function createVersePost(args) {
  return await sharedModels.createVersePost(args); 
}

export async function updateVersePost(args) {
  return await sharedModels.updateVersePost(args); 
}

export async function getVersePost({ userId, postId }) {
  return await sharedModels.getVersePost({
    userId: String(userId),
    postId: String(postId),
  });
}

export async function recordPostView({ postId, userId }) {
  return await sharedModels.recordPostView({
    postId: String(postId),
    userId: String(userId),
  });
}

// Embeddings pipeline 
// Queue (or re-queue) an embedding job for a post (worker will compute CLIP embeddings + write to verse_feed_post_features)
export async function upsertEmbeddingJob({ postId, verseType, payload = {}, status = "pending" }) {
  const row = {
    post_id: postId,
    verse_type: verseType,
    status,
    payload,
    updated_at: new Date().toISOString(),
    locked_at: null,
    locked_by: null,
    last_error: null,
  };

  const { data, error } = await supabase
    .from("verse_embedding_jobs")
    .upsert(row, { onConflict: "post_id,verse_type" })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

// KNN helpers (DB does cosine math; Node just maps ids -> post objects)
export async function aestheticKnnPostIds({ verseType, queryEmbText, limit = 200 }) {
  const { data, error } = await supabase.rpc("aesthetic_knn_post_ids", {
    p_verse_type: verseType,
    p_query: queryEmbText,
    p_limit: limit,
  });
  if (error) throw error;
  return data || [];
}

export async function aestheticRelatedPostIds({ verseType, postId, limit = 24 }) {
  const { data, error } = await supabase.rpc("aesthetic_related_post_ids", {
    p_verse_type: verseType,
    p_post_id: postId,
    p_limit: limit,
  });
  if (error) throw error;
  return data || [];
}

// Update user taste embedding (pass vector literal string: "[0.1,0.2,...]")
export async function upsertFeedUserTasteEmb({ subAccId, verseType, tasteEmbText }) {
  const { error } = await supabase.rpc("upsert_feed_user_taste_emb", {
    p_subaccount_id: subAccId,
    p_verse_type: verseType,
    p_taste_emb: tasteEmbText,
  });
  if (error) throw error;
  return true;
}

//kicker model <3
export async function countPendingEmbeddingJobs({ verseType }) {
  const { count, error } = await supabase
    .from("verse_embedding_jobs")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending")
    .eq("verse_type", verseType);

  if (error) throw error;
  return Number(count || 0);
}

export async function getSearchHistoryById(id, subAccId, verseType) {
  if (!isUuid(id)) return null;

  const { data, error } = await supabase
    .from("verse_search_history")
    .select("*")
    .eq("id", id)
    .eq("sub_acc_id", subAccId)
    .eq("verse_type", verseType)
    .maybeSingle();

  if (error) throw error;
  return data; 
}

export async function getAestheticSeedById(verseType, seedId) {
  const { data, error } = await supabase
    .from("verse_aesthetics_seed")      
    .select("*")
    .eq("verse_type", verseType)
    .eq("seed_key", seedId)              
    .maybeSingle();

  if (error) throw error;
  return data;
}

// ------------------------------------------------------------
// Activities (Supabase)
// ------------------------------------------------------------

export async function upsertActivity({
  verseType,
  recipientSubAccId,
  actorSubAccId,
  activityType,
  objectType,
  objectId,
  payload = {},
  dedupeKey = null,
}) {
  if (!verseType) throw new Error("upsertActivity missing verseType");
  if (!recipientSubAccId) throw new Error("upsertActivity missing recipientSubAccId");
  if (!activityType) throw new Error("upsertActivity missing activityType");
  if (!objectType) throw new Error("upsertActivity missing objectType");
  if (objectId === undefined || objectId === null) throw new Error("upsertActivity missing objectId");

  // If we have a dedupeKey, do a read-then-update so we can increment rollup_count
  if (dedupeKey) {
    const { data: existing, error: selErr } = await supabase
      .from("verse_activities")
      .select("id, rollup_count")
      .eq("verse_type", verseType)
      .eq("recipient_sub_acc_id", recipientSubAccId)
      .eq("dedupe_key", dedupeKey)
      .maybeSingle();

    if (selErr) throw selErr;

    if (existing?.id) {
      const nextRollup = Number(existing.rollup_count || 1) + 1;

      const { data, error } = await supabase
        .from("verse_activities")
        .update({
          actor_sub_acc_id: actorSubAccId,
          activity_type: activityType,
          object_type: objectType,
          object_id: String(objectId),
          payload,
          dedupe_key: dedupeKey,
          rollup_count: nextRollup,
          is_read: false,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .select("*")
        .single();

      if (error) throw error;
      return data;
    }
  }

  const { data, error } = await supabase
    .from("verse_activities")
    .insert([
      {
        verse_type: verseType,
        recipient_sub_acc_id: recipientSubAccId,
        actor_sub_acc_id: actorSubAccId,
        activity_type: activityType,
        object_type: objectType,
        object_id: String(objectId),
        payload,
        dedupe_key: dedupeKey,
        rollup_count: 1,
        is_read: false,
      },
    ])
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function getActivityByDedupeKey({ verseType, recipientSubAccId, dedupeKey }) {
  const { data, error } = await supabase
    .from("verse_activities")
    .select("*")
    .eq("verse_type", verseType)
    .eq("recipient_sub_acc_id", recipientSubAccId)
    .eq("dedupe_key", dedupeKey)
    .maybeSingle();

  if (error) throw error;
  return data;
}

// “Like upsert” style wrappers (what you asked for)
export async function upsertLikePostActivity({
  verseType,
  recipientSubAccId,
  actorSubAccId,
  postId,
  actor = null,
  actors = null,
  intent = null,
  dedupeKey = null,
}) {
  return upsertActivity({
    verseType,
    recipientSubAccId,
    actorSubAccId,
    activityType: "like_post",
    objectType: "post",
    objectId: postId,
    payload: { actor, actors, intent },
    dedupeKey,
  });
}

export async function upsertCommentPostActivity({
  verseType,
  recipientSubAccId,
  actorSubAccId,
  postId,
  commentId = null,
  commentPreview = null,
  actor = null,
  actors = null,
  intent = null,
  dedupeKey = null,
}) {
  return upsertActivity({
    verseType,
    recipientSubAccId,
    actorSubAccId,
    activityType: "comment_post",
    objectType: "post",
    objectId: postId,
    payload: { commentId, commentPreview, actor, actors, intent },
    dedupeKey,
  });
}

export async function upsertFollowActivity({
  verseType,
  recipientSubAccId, // the person being followed
  actorSubAccId, // the follower
  actor = null,
  intent = null,
  dedupeKey = null,
}) {
  return upsertActivity({
    verseType,
    recipientSubAccId,
    actorSubAccId,
    activityType: "follow",
    objectType: "sub_account",
    objectId: actorSubAccId, // object = the follower
    payload: { actor, intent },
    dedupeKey,
  });
}

// Optional but useful for your notifications UI
export async function listActivities({ verseType, recipientSubAccId, limit = 30, beforeAt = null, beforeId = null, unreadOnly = false }) {
  let q = supabase
    .from("verse_activities")
    .select("*")
    .eq("verse_type", verseType)
    .eq("recipient_sub_acc_id", recipientSubAccId);

  if (unreadOnly) q = q.eq("is_read", false);

  if (beforeAt && beforeId) {
    q = q.or(`created_at.lt.${beforeAt},and(created_at.eq.${beforeAt},id.lt.${beforeId})`);
  } else if (beforeAt) {
    q = q.lt("created_at", beforeAt);
  } else if (beforeId) {
    q = q.lt("id", beforeId);
  }

  const { data, error } = await q
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

export async function countUnreadActivities({ verseType, recipientSubAccId }) {
  const { count, error } = await supabase
    .from("verse_activities")
    .select("id", { head: true, count: "exact" })
    .eq("verse_type", verseType)
    .eq("recipient_sub_acc_id", recipientSubAccId)
    .eq("is_read", false);

  if (error) throw error;
  return Number(count || 0);
}

export async function markActivitiesRead({ verseType, recipientSubAccId, activityIds = [] }) {
  if (!Array.isArray(activityIds) || activityIds.length === 0) return 0;

  const { data, error } = await supabase
    .from("verse_activities")
    .update({ is_read: true, updated_at: new Date().toISOString() })
    .eq("verse_type", verseType)
    .eq("recipient_sub_acc_id", recipientSubAccId)
    .in("id", activityIds)
    .select("id");

  if (error) throw error;
  return data?.length || 0;
}

export async function markAllActivitiesRead({ verseType, recipientSubAccId }) {
  const { data, error } = await supabase
    .from("verse_activities")
    .update({ is_read: true, updated_at: new Date().toISOString() })
    .eq("verse_type", verseType)
    .eq("recipient_sub_acc_id", recipientSubAccId)
    .eq("is_read", false)
    .select("id");

  if (error) throw error;
  return data?.length || 0;
}