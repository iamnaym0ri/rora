import { supabase } from "../../shared/db.js";
import { readStore, writeStore } from "./runtimeStore.js";

const STORE_NAME = "rora_main_messaging";
const IS_PRODUCTION = String(process.env.NODE_ENV || "").trim().toLowerCase() === "production";
const ALLOW_RUNTIME_FALLBACK =
  !IS_PRODUCTION
  && process.env.RORA_ALLOW_MAIN_RUNTIME_FALLBACK === "1";
let cachedMode = null;

function shouldFallback(error) {
  const msg = String(error?.message || "").toLowerCase();
  const code = String(error?.code || "");
  return (
    msg.includes("does not exist") ||
    msg.includes("relation") ||
    msg.includes("schema cache") ||
    code === "42P01" ||
    code === "42501"
  );
}

function canFallback(error) {
  return ALLOW_RUNTIME_FALLBACK && shouldFallback(error);
}

async function loadFileState() {
  return await readStore(STORE_NAME, {
    threads: [],
    participants: [],
    messages: [],
    seq: { thread: 1, message: 1 },
  });
}

async function saveFileState(state) {
  await writeStore(STORE_NAME, state);
  return state;
}

function threadIdFile(state) {
  const id = `t_${state.seq.thread++}`;
  return id;
}

function messageIdFile(state) {
  const id = `m_${state.seq.message++}`;
  return id;
}

async function detectMode() {
  if (cachedMode) return cachedMode;

  const { error } = await supabase
    .from("main_message_threads")
    .select("id")
    .limit(1);

  if (error) {
    if (canFallback(error)) {
      cachedMode = "file";
      return cachedMode;
    }
    throw error;
  }

  cachedMode = "db";
  return cachedMode;
}

function sortMessagesAsc(rows = []) {
  return [...rows].sort((a, b) => {
    const at = String(a.created_at || a.createdAt || "");
    const bt = String(b.created_at || b.createdAt || "");
    if (at < bt) return -1;
    if (at > bt) return 1;
    return String(a.id).localeCompare(String(b.id));
  });
}

function sortMessagesDesc(rows = []) {
  return [...rows].sort((a, b) => {
    const at = String(a.created_at || a.createdAt || "");
    const bt = String(b.created_at || b.createdAt || "");
    if (at > bt) return -1;
    if (at < bt) return 1;
    return String(b.id).localeCompare(String(a.id));
  });
}

function shapeThreadSummary({
  thread,
  selfParticipant,
  allParticipants,
  lastMessage,
  unreadCount,
}) {
  const derivedUnread = (() => {
    if (!lastMessage) return 0;
    const lastRead = selfParticipant?.last_read_at || selfParticipant?.lastReadAt || null;
    if (!lastRead) return 1;
    return String(lastMessage.created_at || lastMessage.createdAt) > String(lastRead) ? 1 : 0;
  })();

  return {
    id: thread.id,
    kind: thread.kind || "dm",
    title: thread.title || null,
    meta: thread.meta || {},
    updatedAt: thread.updated_at || thread.updatedAt || null,
    createdAt: thread.created_at || thread.createdAt || null,
    participants: (allParticipants || []).map((p) => ({
      userId: Number(p.user_id || p.userId),
      lastReadAt: p.last_read_at || p.lastReadAt || null,
      joinedAt: p.joined_at || p.joinedAt || null,
    })),
    lastMessage: lastMessage
      ? {
          id: lastMessage.id,
          senderId: Number(lastMessage.sender_id || lastMessage.senderId),
          body: lastMessage.body || "",
          createdAt: lastMessage.created_at || lastMessage.createdAt || null,
        }
      : null,
    unreadCount: Number(unreadCount ?? derivedUnread),
  };
}

async function listThreadsFromDb(userId) {
  const { data: participantRows, error: participantError } = await supabase
    .from("main_message_participants")
    .select("thread_id, user_id, joined_at, last_read_at")
    .eq("user_id", userId);

  if (participantError) throw participantError;

  const threadIds = Array.from(
    new Set(
      (participantRows || [])
        .map((row) => row.thread_id)
        .filter((id) => id != null)
    )
  );
  if (!threadIds.length) return [];

  const { data: threads, error: threadError } = await supabase
    .from("main_message_threads")
    .select("id, kind, title, meta, created_at, updated_at")
    .in("id", threadIds);
  if (threadError) throw threadError;

  const { data: allParticipants, error: allParticipantError } = await supabase
    .from("main_message_participants")
    .select("thread_id, user_id, joined_at, last_read_at")
    .in("thread_id", threadIds);
  if (allParticipantError) throw allParticipantError;

  const { data: allMessages, error: messageError } = await supabase
    .from("main_messages")
    .select("id, thread_id, sender_id, body, created_at")
    .in("thread_id", threadIds)
    .order("created_at", { ascending: false })
    .limit(3000);
  if (messageError) throw messageError;

  const byThreadParticipants = new Map();
  for (const row of allParticipants || []) {
    const key = String(row.thread_id);
    if (!byThreadParticipants.has(key)) byThreadParticipants.set(key, []);
    byThreadParticipants.get(key).push(row);
  }

  const selfByThread = new Map();
  for (const row of participantRows || []) {
    selfByThread.set(String(row.thread_id), row);
  }

  const lastMessageByThread = new Map();
  for (const msg of allMessages || []) {
    const key = String(msg.thread_id);
    if (!lastMessageByThread.has(key)) {
      lastMessageByThread.set(key, msg);
    }
  }

  const unreadByThread = new Map();
  for (const msg of allMessages || []) {
    const key = String(msg.thread_id);
    const self = selfByThread.get(key);
    const lastRead = self?.last_read_at || null;
    // Your OWN messages are never unread to you. Without this check a thread
    // reports every message in it, including the ones you sent — invisible in
    // normal use because sending auto-marks you read, but wrong the moment
    // your own message is newer than your last_read_at (a send that failed to
    // mark, a second device, a restored backup).
    if (Number(msg.sender_id) === Number(userId)) continue;
    if (!lastRead || String(msg.created_at || "") > String(lastRead)) {
      unreadByThread.set(key, Number(unreadByThread.get(key) || 0) + 1);
    }
  }

  const out = (threads || []).map((thread) =>
    shapeThreadSummary({
      thread,
      selfParticipant: selfByThread.get(String(thread.id)) || null,
      allParticipants: byThreadParticipants.get(String(thread.id)) || [],
      lastMessage: lastMessageByThread.get(String(thread.id)) || null,
      unreadCount: unreadByThread.get(String(thread.id)) || 0,
    })
  );

  return out.sort((a, b) => {
    const aTime = a.lastMessage?.createdAt || a.updatedAt || "";
    const bTime = b.lastMessage?.createdAt || b.updatedAt || "";
    if (aTime < bTime) return 1;
    if (aTime > bTime) return -1;
    return String(a.id).localeCompare(String(b.id));
  });
}

async function listThreadsFromFile(userId) {
  const state = await loadFileState();
  const mine = state.participants.filter((p) => Number(p.userId) === Number(userId));
  const threadIds = new Set(mine.map((p) => String(p.threadId)));
  if (!threadIds.size) return [];

  const out = state.threads
    .filter((t) => threadIds.has(String(t.id)))
    .map((thread) => {
      const allParticipants = state.participants.filter(
        (p) => String(p.threadId) === String(thread.id)
      );
      const selfParticipant = allParticipants.find(
        (p) => Number(p.userId) === Number(userId)
      ) || null;
      const threadMessages = state.messages.filter((m) => String(m.threadId) === String(thread.id));
      const lastMessage = sortMessagesDesc(threadMessages)[0] || null;
      const lastRead = selfParticipant?.lastReadAt || null;
      const unreadCount = threadMessages.reduce((acc, row) => {
        // Mirrors the DB path: your own messages are never unread to you.
        if (Number(row.senderId ?? row.sender_id) === Number(userId)) return acc;
        if (!lastRead || String(row.createdAt || "") > String(lastRead)) return acc + 1;
        return acc;
      }, 0);
      return shapeThreadSummary({
        thread,
        selfParticipant,
        allParticipants,
        lastMessage,
        unreadCount,
      });
    })
    .sort((a, b) => {
      const aTime = a.lastMessage?.createdAt || a.updatedAt || "";
      const bTime = b.lastMessage?.createdAt || b.updatedAt || "";
      if (aTime < bTime) return 1;
      if (aTime > bTime) return -1;
      return String(a.id).localeCompare(String(b.id));
    });

  return out;
}

export async function listThreadsForUser(userId) {
  const mode = await detectMode();
  if (mode === "file") return listThreadsFromFile(userId);

  try {
    return await listThreadsFromDb(userId);
  } catch (error) {
    if (!canFallback(error)) throw error;
    cachedMode = "file";
    return listThreadsFromFile(userId);
  }
}

async function getThreadFromDb(userId, threadId, { limit = 60, before = null, since = null } = {}) {
  const { data: membership, error: memberError } = await supabase
    .from("main_message_participants")
    .select("thread_id, user_id, joined_at, last_read_at")
    .eq("thread_id", threadId)
    .eq("user_id", userId)
    .maybeSingle();
  if (memberError) throw memberError;
  if (!membership) return null;

  const { data: thread, error: threadError } = await supabase
    .from("main_message_threads")
    .select("id, kind, title, meta, created_at, updated_at")
    .eq("id", threadId)
    .maybeSingle();
  if (threadError) throw threadError;
  if (!thread) return null;

  const { data: participants, error: participantsError } = await supabase
    .from("main_message_participants")
    .select("thread_id, user_id, joined_at, last_read_at")
    .eq("thread_id", threadId);
  if (participantsError) throw participantsError;

  const requestedLimit = Math.max(1, Math.min(Number(limit) || 60, 200));

  // "since" mode: return only messages newer than cursor (ascending for append)
  if (since) {
    const sinceParsed = parseSinceCursor(since);
    let sinceQuery = supabase
      .from("main_messages")
      .select("id, thread_id, sender_id, body, meta, attachments, created_at")
      .eq("thread_id", threadId)
      .order("created_at", { ascending: true })
      .limit(requestedLimit + 1);

    if (sinceParsed) {
      sinceQuery = sinceQuery.gt("created_at", sinceParsed.ts);
    }

    const { data: sinceMessages, error: sinceErr } = await sinceQuery;
    if (sinceErr) throw sinceErr;

    const sinceRows = sinceMessages || [];
    const sinceHasMore = sinceRows.length > requestedLimit;
    const sincePaged = sinceRows.slice(0, requestedLimit);
    const newest = sincePaged[sincePaged.length - 1];

    return {
      thread: shapeThreadSummary({
        thread,
        selfParticipant: membership,
        allParticipants: participants || [],
        lastMessage: newest || null,
      }),
      messages: sincePaged.map((m) => ({
        id: m.id,
        threadId: m.thread_id,
        senderId: Number(m.sender_id),
        body: m.body || "",
        meta: m.meta || {},
        attachments: m.attachments || [],
        createdAt: m.created_at || null,
      })),
      pagination: {
        hasMore: sinceHasMore,
        nextSince: newest ? `${newest.created_at}|${newest.id}` : null,
        limit: requestedLimit,
      },
    };
  }

  // Default mode: paginate backwards from newest
  let messageQuery = supabase
    .from("main_messages")
    .select("id, thread_id, sender_id, body, meta, attachments, created_at")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: false })
    .limit(requestedLimit + 1);

  if (before) messageQuery = messageQuery.lt("created_at", before);

  const { data: messages, error: messageError } = await messageQuery;
  if (messageError) throw messageError;

  const messageRows = messages || [];
  const hasMore = messageRows.length > requestedLimit;
  const pagedRows = messageRows.slice(0, requestedLimit);
  const oldest = pagedRows[pagedRows.length - 1];
  const nextBefore = hasMore ? (oldest?.created_at || null) : null;

  return {
    thread: shapeThreadSummary({
      thread,
      selfParticipant: membership,
      allParticipants: participants || [],
      lastMessage: pagedRows[0] || null,
    }),
    messages: sortMessagesAsc(pagedRows).map((m) => ({
      id: m.id,
      threadId: m.thread_id,
      senderId: Number(m.sender_id),
      body: m.body || "",
      meta: m.meta || {},
      attachments: m.attachments || [],
      createdAt: m.created_at || null,
    })),
    pagination: {
      hasMore,
      nextBefore,
      limit: requestedLimit,
    },
  };
}

function parseSinceCursor(cursor) {
  if (!cursor) return null;
  const idx = cursor.lastIndexOf("|");
  if (idx < 0) return { ts: cursor, id: null };
  return { ts: cursor.slice(0, idx), id: cursor.slice(idx + 1) };
}

async function getThreadFromFile(userId, threadId, { limit = 60, before = null } = {}) {
  const state = await loadFileState();
  const participants = state.participants.filter(
    (p) => String(p.threadId) === String(threadId)
  );
  const self = participants.find((p) => Number(p.userId) === Number(userId));
  if (!self) return null;

  const thread = state.threads.find((t) => String(t.id) === String(threadId));
  if (!thread) return null;

  const requestedLimit = Math.max(1, Math.min(Number(limit) || 60, 200));
  let messages = state.messages.filter((m) => String(m.threadId) === String(threadId));
  if (before) {
    messages = messages.filter((m) => String(m.createdAt || "") < String(before));
  }
  messages = sortMessagesDesc(messages);
  const hasMore = messages.length > requestedLimit;
  const paged = messages.slice(0, requestedLimit);
  const oldest = paged[paged.length - 1];
  const nextBefore = hasMore ? (oldest?.createdAt || null) : null;

  return {
    thread: shapeThreadSummary({
      thread,
      selfParticipant: self,
      allParticipants: participants,
      lastMessage: paged[0] || null,
    }),
    messages: sortMessagesAsc(paged).map((m) => ({
      id: m.id,
      threadId: m.threadId,
      senderId: Number(m.senderId),
      body: m.body || "",
      meta: m.meta || {},
      createdAt: m.createdAt || null,
    })),
    pagination: {
      hasMore,
      nextBefore,
      limit: requestedLimit,
    },
  };
}

export async function getThreadForUser(userId, threadId, options = {}) {
  const mode = await detectMode();
  if (mode === "file") return getThreadFromFile(userId, threadId, options);

  try {
    return await getThreadFromDb(userId, threadId, options);
  } catch (error) {
    if (!canFallback(error)) throw error;
    cachedMode = "file";
    return getThreadFromFile(userId, threadId, options);
  }
}

async function createThreadInDb({ kind = "dm", title = null, meta = {} }) {
  const payload = {
    kind,
    title,
    meta,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from("main_message_threads")
    .insert(payload)
    .select("id, kind, title, meta, created_at, updated_at")
    .single();
  if (error) throw error;
  return data;
}

async function addParticipantsInDb(threadId, userIds = []) {
  const now = new Date().toISOString();
  const rows = Array.from(new Set(userIds.map((x) => Number(x)).filter((x) => Number.isFinite(x))))
    .map((userId) => ({
      thread_id: threadId,
      user_id: userId,
      joined_at: now,
      last_read_at: now,
    }));

  if (!rows.length) return [];

  const { data, error } = await supabase
    .from("main_message_participants")
    .upsert(rows, { onConflict: "thread_id,user_id" })
    .select("thread_id, user_id, joined_at, last_read_at");
  if (error) throw error;
  return data || [];
}

async function createThreadInFile({ kind = "dm", title = null, meta = {}, participantUserIds = [] }) {
  const state = await loadFileState();
  const now = new Date().toISOString();
  const id = threadIdFile(state);
  const thread = {
    id,
    kind,
    title,
    meta,
    createdAt: now,
    updatedAt: now,
  };
  state.threads.push(thread);

  const ids = Array.from(new Set(participantUserIds.map((x) => Number(x)).filter((x) => Number.isFinite(x))));
  for (const userId of ids) {
    state.participants.push({
      threadId: id,
      userId,
      joinedAt: now,
      lastReadAt: now,
    });
  }
  await saveFileState(state);
  return thread;
}

export async function createThreadWithParticipants({
  kind = "dm",
  title = null,
  meta = {},
  participantUserIds = [],
}) {
  const mode = await detectMode();
  if (mode === "file") {
    const thread = await createThreadInFile({ kind, title, meta, participantUserIds });
    return { id: thread.id, kind: thread.kind, title: thread.title, meta: thread.meta };
  }

  try {
    const thread = await createThreadInDb({ kind, title, meta });
    await addParticipantsInDb(thread.id, participantUserIds);
    return thread;
  } catch (error) {
    if (!canFallback(error)) throw error;
    cachedMode = "file";
    const thread = await createThreadInFile({ kind, title, meta, participantUserIds });
    return { id: thread.id, kind: thread.kind, title: thread.title, meta: thread.meta };
  }
}

async function findDirectThreadInDb(userA, userB) {
  const { data: aRows, error: aErr } = await supabase
    .from("main_message_participants")
    .select("thread_id")
    .eq("user_id", userA);
  if (aErr) throw aErr;

  const { data: bRows, error: bErr } = await supabase
    .from("main_message_participants")
    .select("thread_id")
    .eq("user_id", userB);
  if (bErr) throw bErr;

  const aSet = new Set((aRows || []).map((r) => String(r.thread_id)));
  const overlap = (bRows || [])
    .map((r) => String(r.thread_id))
    .filter((id) => aSet.has(id));
  if (!overlap.length) return null;

  const { data, error } = await supabase
    .from("main_message_threads")
    .select("id, kind, title, meta, created_at, updated_at")
    .in("id", overlap)
    .eq("kind", "dm")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

async function findDirectThreadInFile(userA, userB) {
  const state = await loadFileState();
  const byThread = new Map();
  for (const row of state.participants) {
    const key = String(row.threadId);
    if (!byThread.has(key)) byThread.set(key, new Set());
    byThread.get(key).add(Number(row.userId));
  }

  const hit = state.threads.find((thread) => {
    if (thread.kind !== "dm") return false;
    const users = byThread.get(String(thread.id)) || new Set();
    return users.has(Number(userA)) && users.has(Number(userB));
  });

  return hit || null;
}

export async function findOrCreateDirectThread(userA, userB) {
  const mode = await detectMode();
  if (mode === "file") {
    const existing = await findDirectThreadInFile(userA, userB);
    if (existing) return existing;
    const created = await createThreadInFile({
      kind: "dm",
      participantUserIds: [userA, userB],
      meta: {},
    });
    return created;
  }

  try {
    const existing = await findDirectThreadInDb(userA, userB);
    if (existing) return existing;
    const created = await createThreadInDb({ kind: "dm", title: null, meta: {} });
    await addParticipantsInDb(created.id, [userA, userB]);
    return created;
  } catch (error) {
    if (!canFallback(error)) throw error;
    cachedMode = "file";
    const existing = await findDirectThreadInFile(userA, userB);
    if (existing) return existing;
    const created = await createThreadInFile({
      kind: "dm",
      participantUserIds: [userA, userB],
      meta: {},
    });
    return created;
  }
}

async function addMessageInDb({ threadId, senderUserId, body, meta = {} }) {
  // Extract attachments for dedicated column (parity with dm_messages)
  const attachments = Array.isArray(meta.attachments) && meta.attachments.length > 0
    ? meta.attachments
    : null;

  const payload = {
    thread_id: threadId,
    sender_id: Number(senderUserId),
    body: String(body || ""),
    meta,
    attachments,
    created_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from("main_messages")
    .insert(payload)
    .select("id, thread_id, sender_id, body, meta, attachments, created_at")
    .single();
  if (error) throw error;

  const { error: updateError } = await supabase
    .from("main_message_threads")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", threadId);

  if (updateError && !shouldFallback(updateError)) {
    throw updateError;
  }

  return data;
}

async function addMessageInFile({ threadId, senderUserId, body, meta = {} }) {
  const state = await loadFileState();
  const now = new Date().toISOString();
  const id = messageIdFile(state);
  const message = {
    id,
    threadId: String(threadId),
    senderId: Number(senderUserId),
    body: String(body || ""),
    meta,
    createdAt: now,
  };
  state.messages.push(message);

  const thread = state.threads.find((t) => String(t.id) === String(threadId));
  if (thread) thread.updatedAt = now;

  await saveFileState(state);
  return message;
}

export async function addMessage({ threadId, senderUserId, body, meta = {} }) {
  const mode = await detectMode();
  if (mode === "file") {
    return await addMessageInFile({ threadId, senderUserId, body, meta });
  }

  try {
    return await addMessageInDb({ threadId, senderUserId, body, meta });
  } catch (error) {
    if (!canFallback(error)) throw error;
    cachedMode = "file";
    return await addMessageInFile({ threadId, senderUserId, body, meta });
  }
}

async function markThreadReadInDb({ threadId, userId, readAt = null }) {
  // Use RPC for DB server time (avoids clock skew between app and DB)
  const { data: lastReadAt, error: rpcErr } = await supabase.rpc("mark_main_thread_read", {
    p_thread_id: Number(threadId),
    p_user_id: Number(userId),
  });

  if (rpcErr) {
    // Fallback to manual update if RPC doesn't exist yet
    const stamp = readAt || new Date().toISOString();
    const { data, error } = await supabase
      .from("main_message_participants")
      .update({ last_read_at: stamp })
      .eq("thread_id", threadId)
      .eq("user_id", userId)
      .select("thread_id, user_id, last_read_at")
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  return { thread_id: threadId, user_id: userId, last_read_at: lastReadAt };
}

async function markThreadReadInFile({ threadId, userId, readAt = null }) {
  const stamp = readAt || new Date().toISOString();
  const state = await loadFileState();
  const row = state.participants.find(
    (p) => String(p.threadId) === String(threadId) && Number(p.userId) === Number(userId)
  );
  if (!row) return null;
  row.lastReadAt = stamp;
  await saveFileState(state);
  return row;
}

export async function markThreadRead({ threadId, userId, readAt = null }) {
  const mode = await detectMode();
  if (mode === "file") return markThreadReadInFile({ threadId, userId, readAt });

  try {
    return await markThreadReadInDb({ threadId, userId, readAt });
  } catch (error) {
    if (!canFallback(error)) throw error;
    cachedMode = "file";
    return markThreadReadInFile({ threadId, userId, readAt });
  }
}

export async function countUnreadThreads(userId) {
  const threads = await listThreadsForUser(userId);
  return threads.reduce((acc, row) => acc + Number(row.unreadCount || 0), 0);
}

export async function getBackendMode() {
  return await detectMode();
}
