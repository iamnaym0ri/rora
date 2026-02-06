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

// activity

export async function upsertActivity({
  verseType,
  recipientSubAccId,
  actorSubAccId = null,
  activityType,
  objectType = null,
  objectId = null,
  payload = {},
  dedupeKey = null,
}) {
  const q = `
    insert into verse_activities (
      verse_type, recipient_sub_acc_id, actor_sub_acc_id,
      activity_type, object_type, object_id,
      payload, dedupe_key
    )
    values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8)
    on conflict (recipient_sub_acc_id, dedupe_key)
    do update set
      actor_sub_acc_id = excluded.actor_sub_acc_id,
      activity_type = excluded.activity_type,
      object_type = excluded.object_type,
      object_id = excluded.object_id,
      payload = excluded.payload,
      rollup_count = verse_activities.rollup_count + 1,
      is_read = false,
      read_at = null,
      updated_at = now()
    returning *;
  `;

  const params = [
    verseType,
    recipientSubAccId,
    actorSubAccId,
    activityType,
    objectType,
    objectId,
    JSON.stringify(payload || {}),
    dedupeKey, // can be null
  ];

  const { rows } = await db.query(q, params);
  return rows[0] || null;
}

//likes
export async function upsertLikePostActivity({
  verseType,
  recipientSubAccId,
  actorSubAccId,
  postId,
  actor = {},          // {id, username, name, pfp}
  intent = null,       // { type, payload }
  windowSec = 120,     // rollup window (tune this)
}) {
  const now = Date.now();
  const bucket = Math.floor(now / (windowSec * 1000));
  const dedupeKey = `like_post:${postId}:${bucket}`;

  const payload = {
    actorId: String(actorSubAccId),
    actor,
    // seed arrays for first insert
    actors: [actor],
    actorIds: [String(actorSubAccId)],
    postId: Number(postId),
    intent: intent || {
      type: "OPEN_POST_FOCUS",
      payload: { postId: Number(postId), verseType },
    },
  };

  const q = `
    insert into verse_activities (
      verse_type, recipient_sub_acc_id, actor_sub_acc_id,
      activity_type, object_type, object_id,
      payload, dedupe_key
    )
    values ($1,$2,$3,'like_post','post',$4,$5::jsonb,$6)
    on conflict (recipient_sub_acc_id, dedupe_key)
    do update set
      actor_sub_acc_id = excluded.actor_sub_acc_id,
      activity_type = excluded.activity_type,
      object_type = excluded.object_type,
      object_id = excluded.object_id,

      payload = case
        -- if this actor already exists in actorIds, don't duplicate; just update "latest actor"
        when (coalesce(verse_activities.payload->'actorIds','[]'::jsonb) ? (excluded.payload->>'actorId'))
        then jsonb_set(verse_activities.payload, '{actor}', excluded.payload->'actor', true)

        else
          -- prepend actor into actors (cap 3), prepend actorId into actorIds (cap 10), update "latest actor"
          jsonb_set(
            jsonb_set(
              jsonb_set(
                verse_activities.payload,
                '{actor}',
                excluded.payload->'actor',
                true
              ),
              '{actors}',
              coalesce((
                select jsonb_agg(value) from (
                  select value
                  from jsonb_array_elements(
                    jsonb_build_array(excluded.payload->'actor')
                    || coalesce(verse_activities.payload->'actors','[]'::jsonb)
                  )
                  limit 3
                ) t
              ), '[]'::jsonb),
              true
            ),
            '{actorIds}',
            coalesce((
              select jsonb_agg(value) from (
                select value
                from jsonb_array_elements(
                  jsonb_build_array(to_jsonb(excluded.payload->>'actorId'))
                  || coalesce(verse_activities.payload->'actorIds','[]'::jsonb)
                )
                limit 10
              ) t2
            ), '[]'::jsonb),
            true
          )
      end,

      rollup_count = case
        when (coalesce(verse_activities.payload->'actorIds','[]'::jsonb) ? (excluded.payload->>'actorId'))
        then verse_activities.rollup_count
        else verse_activities.rollup_count + 1
      end,

      is_read = false,
      read_at = null,
      updated_at = now()
    returning *;
  `;

  const { rows } = await db.query(q, [
    verseType,
    recipientSubAccId,
    actorSubAccId,
    Number(postId),
    JSON.stringify(payload),
    dedupeKey,
  ]);

  return rows?.[0] || null;
}


export async function listActivities({
  verseType,
  recipientSubAccId,
  unreadOnly = false,
  limit = 50,
  beforeAt = null,  // timestamptz ISO
  beforeId = null,  // bigint
}) {
  const lim = Math.max(10, Math.min(Number(limit || 50), 100));

  const q = `
    select
      id, verse_type, recipient_sub_acc_id, actor_sub_acc_id,
      activity_type, object_type, object_id,
      payload, is_read, read_at, rollup_count,
      created_at, updated_at
    from verse_activities
    where recipient_sub_acc_id = $1
      and verse_type = $2
      and ($3::boolean = false or is_read = false)
      and (
        $4::timestamptz is null
        or created_at < $4::timestamptz
        or (created_at = $4::timestamptz and id < coalesce($5::bigint, 9223372036854775807))
      )
    order by created_at desc, id desc
    limit $6;
  `;

  const { rows } = await db.query(q, [
    recipientSubAccId,
    verseType,
    !!unreadOnly,
    beforeAt,
    beforeId,
    lim,
  ]);

  return rows || [];
}

export async function markActivitiesRead({ recipientSubAccId, ids = [] }) {
  const arr = (ids || []).map((x) => Number(x)).filter((n) => Number.isFinite(n));
  if (!arr.length) return 0;

  const q = `
    update verse_activities
    set is_read = true, read_at = now(), updated_at = now()
    where recipient_sub_acc_id = $1
      and id = any($2::bigint[])
      and is_read = false;
  `;

  const r = await db.query(q, [recipientSubAccId, arr]);
  return r.rowCount || 0;
}

export async function markAllActivitiesRead({ recipientSubAccId, verseType }) {
  const q = `
    update verse_activities
    set is_read = true, read_at = now(), updated_at = now()
    where recipient_sub_acc_id = $1
      and verse_type = $2
      and is_read = false;
  `;
  const r = await db.query(q, [recipientSubAccId, verseType]);
  return r.rowCount || 0;
}

export async function countUnreadActivities({ recipientSubAccId, verseType }) {
  const q = `
    select count(*)::int as n
    from verse_activities
    where recipient_sub_acc_id = $1
      and verse_type = $2
      and is_read = false;
  `;
  const { rows } = await db.query(q, [recipientSubAccId, verseType]);
  return rows?.[0]?.n ?? 0;
}

export async function getActivityByDedupeKey({ verseType, recipientSubAccId, dedupeKey }) {
  const { rows } = await db.query(
    `
    SELECT id, payload, rollup_count
    FROM verse_activities
    WHERE verse_type = $1
      AND recipient_sub_acc_id = $2
      AND dedupe_key = $3
    LIMIT 1
    `,
    [verseType, recipientSubAccId, dedupeKey]
  );

  return rows[0] || null;
}




