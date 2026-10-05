import { insertOperationRow } from "../reliability/operationIdentity.js";
import { logger } from "../../shared/logger.js";
import { notifyCommittedMessage } from "../../pushArch/dmNotificationProducer.js";
import { supabase } from "../../shared/db.js";
import { readStore, writeStore } from "./runtimeStore.js";
import {
  emitMainThreadChanged,
  emitMainThreadMessage,
} from "../../realtimeArch/realtimeEmit.js";
import {
  messageColumns,
  mutationArguments,
  openMessageRow,
  openMessageRows,
  protectedConversationsMode,
} from "../contracts/protectedConversations.js";
import { afterMessageCursor, beforeMessageCursor, parseMessageCursor } from "../contracts/messageCursor.js";

// The JSON-file store behind `RORA_ALLOW_MAIN_RUNTIME_FALLBACK` is a development
// artifact: bodies there are never sealed. Only the DB path speaks the codec.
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

function compareMessageIds(a, b) {
  // Main database IDs are bigint. Lexical ordering would put 10 before 9 at
  // a historical timestamp tie, disagreeing with the cursor's SQL ordering.
  if (/^\d+$/.test(String(a)) && /^\d+$/.test(String(b))) {
    const left = BigInt(a), right = BigInt(b);
    return left < right ? -1 : left > right ? 1 : 0;
  }
  return String(a).localeCompare(String(b));
}

function sortMessagesAsc(rows = []) {
  return [...rows].sort((a, b) => {
    const at = String(a.created_at || a.createdAt || "");
    const bt = String(b.created_at || b.createdAt || "");
    if (at < bt) return -1;
    if (at > bt) return 1;
    return compareMessageIds(a.id, b.id);
  });
}

function sortMessagesDesc(rows = []) {
  return [...rows].sort((a, b) => {
    const at = String(a.created_at || a.createdAt || "");
    const bt = String(b.created_at || b.createdAt || "");
    if (at > bt) return -1;
    if (at < bt) return 1;
    return compareMessageIds(b.id, a.id);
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
    // The viewer's own seat state. `closedAt` is why a thread can exist and
    // still be absent from one side's rail; `viewerRole` decides which group
    // controls that side is offered.
    closedAt: selfParticipant?.closed_at || selfParticipant?.closedAt || null,
    viewerRole: selfParticipant?.role || (thread.kind === "group" ? "member" : null),
    participants: (allParticipants || []).map((p) => ({
      userId: Number(p.user_id || p.userId),
      // Read positions belong to the requesting seat, not its peers. Keep
      // the own-position contract without exposing another person's reads.
      ...(Number(p.user_id ?? p.userId) === Number(selfParticipant?.user_id ?? selfParticipant?.userId)
        ? { lastReadAt: p.last_read_at || p.lastReadAt || null }
        : {}),
      joinedAt: p.joined_at || p.joinedAt || null,
      role: p.role || (thread.kind === "group" ? "member" : null),
    })),
    lastMessage: lastMessage
      ? {
          id: lastMessage.id,
          senderId: Number(lastMessage.sender_id || lastMessage.senderId),
          body: lastMessage.body || "",
          meta: lastMessage.meta || {},
          createdAt: lastMessage.created_at || lastMessage.createdAt || null,
        }
      : null,
    unreadCount: Number(unreadCount ?? derivedUnread),
  };
}

async function listThreadsFromDb(userId) {
  // `.is("closed_at", null)` is the rail filter. A thread the viewer closed
  // still exists, still holds its history, and still reaches the OTHER side —
  // it is simply not one of this viewer's open seats. Filtering here rather
  // than after the fold also keeps its last message out of the preview and
  // its unread messages out of the badge.
  const { data: participantRows, error: participantError } = await supabase
    .from("main_message_participants")
    .select("thread_id, user_id, joined_at, last_read_at, closed_at, role")
    .eq("user_id", userId)
    .is("closed_at", null);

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
    .select("thread_id, user_id, joined_at, last_read_at, closed_at, role")
    .in("thread_id", threadIds);
  if (allParticipantError) throw allParticipantError;

  const { data: sealedMessages, error: messageError } = await supabase
    .from("main_messages")
    .select("id, thread_id, sender_id, body, body_enc, meta, created_at")
    .in("thread_id", threadIds)
    .order("created_at", { ascending: false })
    .limit(3000);
  if (messageError) throw messageError;
  // Up to 3,000 rows feed the unread counts, which never read a body. Only the
  // newest message of each listed thread is shown, so only those are opened —
  // one decryption per thread, not one per scanned row.
  const allMessages = sealedMessages || [];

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
      lastMessageByThread.set(key, openMessageRow({ table: "main_messages", row: msg }));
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
  const mine = state.participants.filter(
    (p) => Number(p.userId) === Number(userId) && !p.closedAt
  );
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
    .select("thread_id, user_id, joined_at, last_read_at, closed_at, role")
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
    .select("thread_id, user_id, joined_at, last_read_at, closed_at, role")
    .eq("thread_id", threadId);
  if (participantsError) throw participantsError;

  const requestedLimit = Math.max(1, Math.min(Number(limit) || 60, 200));

  // "since" mode: return only messages newer than cursor (ascending for append).
  // Newer is (created_at, id) order, so a page that ends inside one instant
  // resumes inside it (contracts/messageCursor.js).
  if (since) {
    const sinceParsed = parseMessageCursor(since);
    let sinceQuery = supabase
      .from("main_messages")
      .select("id, thread_id, sender_id, body, body_enc, meta, attachments, created_at, edited_at")
      .eq("thread_id", threadId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(requestedLimit + 1);

    if (sinceParsed) {
      sinceQuery = afterMessageCursor(sinceQuery, sinceParsed, { id: "bigint" });
    }

    const { data: sinceMessages, error: sinceErr } = await sinceQuery;
    if (sinceErr) throw sinceErr;

    const sinceRows = openMessageRows({ table: "main_messages", rows: sinceMessages || [] });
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
        editedAt: m.edited_at || null,
      })),
      pagination: {
        hasMore: sinceHasMore,
        nextSince: newest ? `${newest.created_at}|${newest.id}` : null,
        limit: requestedLimit,
      },
    };
  }

  // Default mode: paginate backwards from newest, including historical ties.
  let messageQuery = supabase
    .from("main_messages")
    .select("id, thread_id, sender_id, body, body_enc, meta, attachments, created_at, edited_at")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(requestedLimit + 1);

  if (before) messageQuery = beforeMessageCursor(messageQuery, parseMessageCursor(before));

  const { data: messages, error: messageError } = await messageQuery;
  if (messageError) throw messageError;

  const messageRows = openMessageRows({ table: "main_messages", rows: messages || [] });
  const hasMore = messageRows.length > requestedLimit;
  const pagedRows = messageRows.slice(0, requestedLimit);
  const oldest = pagedRows[pagedRows.length - 1];
  const nextBefore = hasMore && oldest ? `${oldest.created_at}|${oldest.id}` : null;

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
      editedAt: m.edited_at || null,
    })),
    pagination: {
      hasMore,
      nextBefore,
      limit: requestedLimit,
    },
  };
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
    const cursor = parseMessageCursor(before);
    messages = messages.filter((m) => {
      const at = String(m.createdAt || "");
      return at < cursor.ts || (at === cursor.ts && cursor.id != null && compareMessageIds(m.id, cursor.id) < 0);
    });
  }
  messages = sortMessagesDesc(messages);
  const hasMore = messages.length > requestedLimit;
  const paged = messages.slice(0, requestedLimit);
  const oldest = paged[paged.length - 1];
  const nextBefore = hasMore && oldest ? `${oldest.createdAt}|${oldest.id}` : null;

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
      attachments: m.attachments || m.meta?.attachments || [],
      createdAt: m.createdAt || null,
      editedAt: m.editedAt || null,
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

async function addParticipantsInDb(threadId, userIds = [], { role = "member", roleByUserId = null } = {}) {
  const now = new Date().toISOString();
  const rows = Array.from(new Set(userIds.map((x) => Number(x)).filter((x) => Number.isFinite(x))))
    .map((userId) => ({
      thread_id: threadId,
      user_id: userId,
      joined_at: now,
      last_read_at: now,
      // Re-seating someone who had closed the thread must clear the closure,
      // otherwise being added back to a group leaves an invisible seat.
      closed_at: null,
      role: roleByUserId?.[String(userId)] || role,
    }));

  if (!rows.length) return [];

  const { data, error } = await supabase
    .from("main_message_participants")
    .upsert(rows, { onConflict: "thread_id,user_id" })
    .select("thread_id, user_id, joined_at, last_read_at, closed_at, role");
  if (error) throw error;
  return data || [];
}

async function createThreadInFile({ kind = "dm", title = null, meta = {}, participantUserIds = [], roleByUserId = null }) {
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
      closedAt: null,
      role: roleByUserId?.[String(userId)] || "member",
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
  roleByUserId = null,
}) {
  const mode = await detectMode();
  if (mode === "file") {
    const thread = await createThreadInFile({ kind, title, meta, participantUserIds, roleByUserId });
    return { id: thread.id, kind: thread.kind, title: thread.title, meta: thread.meta };
  }

  try {
    const thread = await createThreadInDb({ kind, title, meta });
    try {
      await addParticipantsInDb(thread.id, participantUserIds, { roleByUserId });
    } catch (participantError) {
      // Thread creation and participant insertion are separate PostgREST calls.
      // If the second call fails, do not leave an inaccessible orphan behind.
      await supabase.from("main_message_threads").delete().eq("id", thread.id);
      throw participantError;
    }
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
  let overlap = (bRows || [])
    .map((r) => String(r.thread_id))
    .filter((id) => aSet.has(id));
  if (!overlap.length) return null;

  // A conversation whose every seat is closed has ended: its media removal is
  // queued and the database refuses to reopen it or add to it. A new direct
  // message between the same people starts a new thread instead of landing in
  // one that is being destroyed.
  const { data: seatRows, error: seatErr } = await supabase
    .from("main_message_participants")
    .select("thread_id, closed_at")
    .in("thread_id", overlap);
  if (seatErr) throw seatErr;
  const openThreads = new Set((seatRows || []).filter((row) => !row.closed_at).map((row) => String(row.thread_id)));
  overlap = overlap.filter((id) => openThreads.has(id));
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

async function addMessageInDb({ threadId, senderUserId, body, meta = {}, operation = null }) {
  // Extract attachments for dedicated column (parity with dm_messages)
  const attachments = Array.isArray(meta.attachments) && meta.attachments.length > 0
    ? meta.attachments
    : null;

  // An envelope is bound to its row id, so a sealing mode takes the id from
  // the table's own sequence BEFORE the insert and writes it explicitly. In
  // `off` mode the insert is exactly what it always was — the database assigns
  // the id — so an unset flag never depends on the migration being live.
  const mode = protectedConversationsMode();
  let id = null;
  if (mode !== "off") {
    const { data: allocated, error: allocError } = await supabase.rpc("allocate_main_message_id_v1");
    if (allocError) throw allocError;
    id = Number(Array.isArray(allocated) ? allocated[0] : allocated);
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw Object.assign(new Error("allocate_main_message_id_v1 returned no id"), { code: "main_message_id_unavailable" });
    }
  }

  const payload = {
    ...(id === null ? {} : { id }),
    thread_id: threadId,
    sender_id: Number(senderUserId),
    // `body` and/or `body_enc` — the codec decides by mode.
    ...messageColumns({ table: "main_messages", id, text: String(body || ""), mode }),
    meta,
    attachments,
    created_at: new Date().toISOString(),
  };
  const inserted = await insertOperationRow('main_messages', payload, operation);
  // Opened before it is emitted or returned: the envelope stays in the table.
  const data = openMessageRow({ table: "main_messages", row: inserted });
  if (inserted.operationReplayed) { Object.defineProperty(data, "operationReplayed", { value: true }); return data; }

  const { error: updateError } = await supabase
    .from("main_message_threads")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", threadId);

  if (updateError && !shouldFallback(updateError)) {
    logger.warn({ code: updateError.code, context: "messaging.touchThread", threadId }, "Message committed; thread timestamp update failed");
  }

  // The one CONTENT flow. The row is shaped into the Rora application message
  // contract inside the emitter — no column name crosses the boundary — and
  // every subscriber to this thread topic has already been proved a participant.
  emitMainThreadMessage({ threadId, row: data });
  notifyCommittedMessage(data.id);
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

export async function addMessage({ threadId, senderUserId, body, meta = {}, operation = null }) {
  const mode = await detectMode();
  if (mode === "file") {
    if (operation) throw Object.assign(new Error("Durable send storage unavailable"), { code: "operation_store_unavailable" });
    return await addMessageInFile({ threadId, senderUserId, body, meta });
  }

  try {
    return await addMessageInDb({ threadId, senderUserId, body, meta, operation });
  } catch (error) {
    if (operation || !canFallback(error)) throw error;
    cachedMode = "file";
    return await addMessageInFile({ threadId, senderUserId, body, meta });
  }
}

async function findMessageForParticipantInDb({ userId, threadId, messageId }) {
  const { data: membership, error: membershipError } = await supabase
    .from("main_message_participants")
    .select("thread_id")
    .eq("thread_id", threadId)
    .eq("user_id", userId)
    .maybeSingle();
  if (membershipError) throw membershipError;
  if (!membership) return null;

  const { data, error } = await supabase
    .from("main_messages")
    .select("id, thread_id, sender_id, body, body_enc, meta, attachments, created_at, edited_at")
    .eq("id", messageId)
    .eq("thread_id", threadId)
    .maybeSingle();
  if (error) throw error;
  return normalizeMutationResult(openMessageRow({ table: "main_messages", row: data }));
}

async function findMessageForParticipantInFile({ userId, threadId, messageId }) {
  const state = await loadFileState();
  const membership = state.participants.some((row) => (
    String(row.threadId) === String(threadId) && Number(row.userId) === Number(userId)
  ));
  if (!membership) return null;
  const message = state.messages.find((row) => (
    String(row.id) === String(messageId) && String(row.threadId) === String(threadId)
  ));
  return normalizeMutationResult(message);
}

export async function findMessageForParticipant({ userId, threadId, messageId }) {
  const mode = await detectMode();
  if (mode === "file") return findMessageForParticipantInFile({ userId, threadId, messageId });
  try {
    return await findMessageForParticipantInDb({ userId, threadId, messageId });
  } catch (error) {
    if (!canFallback(error)) throw error;
    cachedMode = "file";
    return findMessageForParticipantInFile({ userId, threadId, messageId });
  }
}

// Builds a fresh object field by field: a `body_enc` on the input row can
// never ride through to the caller. Callers still open the row first, so
// `body` here is the message and not an empty sealed column.
function normalizeMutationResult(row) {
  if (!row || typeof row !== "object") return null;
  const meta = row.meta || {};
  return {
    id: row.id,
    threadId: row.thread_id ?? row.threadId,
    senderId: Number(row.sender_id ?? row.senderId),
    body: row.body || "",
    meta,
    attachments: row.attachments || (Array.isArray(meta.attachments) ? meta.attachments : []),
    createdAt: row.created_at ?? row.createdAt ?? null,
    editedAt: row.edited_at ?? row.editedAt ?? null,
  };
}

async function mutateOwnedMessageInDb({ messageId, threadId, senderUserId, operation, body = null }) {
  const { data, error } = await supabase.rpc("mutate_owned_main_message_v1", {
    p_message_id: Number(messageId),
    p_thread_id: Number(threadId),
    p_sender_user_id: Number(senderUserId),
    p_operation: operation,
    // An edit carries the body the way an insert does — readable, sealed or
    // both by mode — bound to the same numeric id the RPC updates, so the
    // context matches what `openMessageRow` derives from the returned row.
    ...(operation === "edit"
      ? mutationArguments({ table: "main_messages", id: Number(messageId), text: String(body || "").trim() })
      : { p_body: null, p_body_enc: null }),
  });
  if (error) throw error;
  const semantic = Array.isArray(data) ? data[0] : data;
  // `result` is the whole row (`to_jsonb(target)`) on every outcome, envelope
  // included; it is opened before it is shaped for the caller.
  return {
    outcome: semantic?.outcome || "not_found",
    result: normalizeMutationResult(openMessageRow({ table: "main_messages", row: semantic?.result })),
  };
}

async function mutateOwnedMessageInFile({ messageId, threadId, senderUserId, operation, body = null }) {
  const state = await loadFileState();
  const isParticipant = state.participants.some((row) => (
    String(row.threadId) === String(threadId)
    && Number(row.userId) === Number(senderUserId)
  ));
  if (!isParticipant) return { outcome: "not_found", result: null };

  const index = state.messages.findIndex((row) => (
    String(row.id) === String(messageId)
    && String(row.threadId) === String(threadId)
    && Number(row.senderId) === Number(senderUserId)
  ));
  if (index < 0) return { outcome: "not_found", result: null };

  const existing = state.messages[index];
  const attachments = Array.isArray(existing?.attachments) && existing.attachments.length
    ? existing.attachments
    : (Array.isArray(existing?.meta?.attachments) ? existing.meta.attachments : []);
  const shared = String(existing?.meta?.type || "").trim().toLowerCase() === "shared_content";
  if (operation === "edit" && (attachments.length > 0 || shared)) {
    return { outcome: "not_editable", result: normalizeMutationResult(existing) };
  }

  if (operation === "edit") {
    const nextBody = String(body || "").trim();
    if (!nextBody) return { outcome: "invalid_body", result: normalizeMutationResult(existing) };
    const editedAt = new Date().toISOString();
    state.messages[index] = { ...existing, body: nextBody, editedAt };
    await saveFileState(state);
    return { outcome: "updated", result: normalizeMutationResult(state.messages[index]) };
  }

  const removed = normalizeMutationResult(existing);
  state.messages.splice(index, 1);
  state.messages = state.messages.map((row) => {
    if (String(row.threadId) !== String(threadId)) return row;
    if (String(row?.meta?.replyToMessageId || row?.meta?.replyToId || "") !== String(messageId)) return row;
    const nextMeta = { ...(row.meta || {}) };
    delete nextMeta.replyToMessageId;
    delete nextMeta.replyToId;
    delete nextMeta.replyToName;
    delete nextMeta.replyToSnippet;
    nextMeta.replyRemoved = true;
    return { ...row, meta: nextMeta };
  });
  const thread = state.threads.find((row) => String(row.id) === String(threadId));
  if (thread) {
    const remaining = state.messages
      .filter((row) => String(row.threadId) === String(threadId))
      .sort((left, right) => String(right.createdAt || "").localeCompare(String(left.createdAt || "")));
    thread.updatedAt = remaining[0]?.createdAt || thread.createdAt || new Date().toISOString();
  }
  await saveFileState(state);
  return { outcome: "deleted", result: removed };
}

export async function mutateOwnedMessage(args) {
  const mode = await detectMode();
  let mutation;
  if (mode === "file") {
    mutation = await mutateOwnedMessageInFile(args);
  } else {
    try {
      mutation = await mutateOwnedMessageInDb(args);
    } catch (error) {
      if (!canFallback(error)) throw error;
      cachedMode = "file";
      mutation = await mutateOwnedMessageInFile(args);
    }
  }

  // Inserts have their own content event. Edits and deletes are intentionally
  // content-free doorbells after (and only after) the durable mutation.
  if (mutation?.outcome === "updated" || mutation?.outcome === "deleted") {
    emitMainThreadChanged({ threadId: args?.threadId });
  }
  return mutation;
}

async function markThreadReadInDb({ threadId, userId, readAt = null }) {
  // The caller's seat first. `mark_main_thread_read` returns a timestamp for
  // ANY caller, seated or not, so without this a signed-in account could
  // "read" a thread it is not in, get a 200, and ring every open view of it
  // (8B doorbell trace, 2026-10-02). No seat: no read, no doorbell, and the
  // route answers 404 as it already does for a null marker.
  const { data: seat, error: seatError } = await supabase
    .from("main_message_participants")
    .select("last_read_at")
    .eq("thread_id", threadId)
    .eq("user_id", userId)
    .maybeSingle();
  if (seatError) throw seatError;
  if (!seat) return null;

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
    return data ? { ...data, changed: readMarkMoved(seat.last_read_at, data.last_read_at) } : null;
  }

  return { thread_id: threadId, user_id: userId, last_read_at: lastReadAt, changed: readMarkMoved(seat.last_read_at, lastReadAt) };
}

// Both values come from PostgREST in the same format, so an identical string
// is the same instant. Anything else counts as a move: an unneeded doorbell
// costs a reload, a missing one leaves another device stale.
function readMarkMoved(before, after) {
  return before == null || after == null || String(before) !== String(after);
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

/**
 * `announce: false` is for the send and forward paths. Their insert already
 * rang this thread's doorbell for the same action a few milliseconds earlier;
 * the sender's own read position is invisible to every client (own messages
 * are never unread, and no client renders another seat's read mark), so a
 * second doorbell only cost every open device one more full reload.
 */
export async function markThreadRead({ threadId, userId, readAt = null, announce = true }) {
  const mode = await detectMode();
  let marker;
  if (mode === "file") {
    marker = await markThreadReadInFile({ threadId, userId, readAt });
  } else {
    try {
      marker = await markThreadReadInDb({ threadId, userId, readAt });
    } catch (error) {
      if (!canFallback(error)) throw error;
      cachedMode = "file";
      marker = await markThreadReadInFile({ threadId, userId, readAt });
    }
  }

  // Read state is shared thread state, but the event remains a doorbell. A
  // missing seat produces no marker and therefore no notification, and a read
  // that moved nothing (a repeated credit, an old client crediting its own
  // send) rings nobody.
  if (announce && (marker?.last_read_at || marker?.lastReadAt) && marker?.changed !== false) {
    emitMainThreadChanged({ threadId });
  }
  return marker;
}

/**
 * Total unread DMs for a user — the number behind the Messages dock badge.
 *
 * This used to fold `listThreadsForUser`, which costs FOUR round trips and
 * builds full thread summaries (participants, last message, titles) purely to
 * sum one integer. The badge polls on every authenticated page, so that was
 * the single most expensive recurring query in the product.
 *
 * Two round trips now: the caller's own seats, then the messages in those
 * threads that are newer than the earliest seat's read position. Bounded the
 * same way the Look Into counter is — floored by `last_read_at` and capped —
 * so cost tracks UNREAD messages, not history.
 *
 * `main_message_participants.last_read_at` is NOT NULL, so there is always a
 * floor here (unlike `dm_members`, where a null means "never read").
 *
 * Keeps the file-mode fallback: `listThreadsFromFile` already computes this
 * correctly and the dev fallback path must not silently diverge.
 */
const UNREAD_SCAN_CAP = 500;

export async function countUnreadThreads(userId) {
  const mode = await detectMode();
  if (mode === "file") {
    const threads = await listThreadsFromFile(userId);
    return threads.reduce((acc, row) => acc + Number(row.unreadCount || 0), 0);
  }

  try {
    const { data: seats, error: seatError } = await supabase
      .from("main_message_participants")
      .select("thread_id, last_read_at")
      .eq("user_id", userId)
      // Same rail filter as listThreadsFromDb. A closed thread has no row to
      // click, so counting it would leave a badge the user cannot clear.
      .is("closed_at", null);
    if (seatError) throw seatError;

    const rows = seats || [];
    if (rows.length === 0) return 0;

    const threadIds = [...new Set(rows.map((row) => row.thread_id).filter((id) => id != null))];
    if (threadIds.length === 0) return 0;

    const floor = rows
      .map((row) => row.last_read_at)
      .filter(Boolean)
      .sort()[0] || null;

    let query = supabase
      .from("main_messages")
      .select("thread_id, sender_id, created_at")
      .in("thread_id", threadIds)
      // Your own messages are never unread to you. Excluded in the query so
      // the cap is spent on rows that can actually count.
      .neq("sender_id", userId)
      .order("created_at", { ascending: false })
      .limit(UNREAD_SCAN_CAP);
    if (floor) query = query.gt("created_at", floor);

    const { data: messages, error: messageError } = await query;
    if (messageError) throw messageError;

    const readAt = new Map(rows.map((row) => [String(row.thread_id), row.last_read_at]));
    let total = 0;
    for (const message of messages || []) {
      const lastRead = readAt.get(String(message.thread_id));
      if (lastRead === undefined) continue; // not a thread this user belongs to
      if (lastRead && !(String(message.created_at || "") > String(lastRead))) continue;
      total += 1;
    }
    return total;
  } catch (error) {
    if (!canFallback(error)) throw error;
    cachedMode = "file";
    const threads = await listThreadsFromFile(userId);
    return threads.reduce((acc, row) => acc + Number(row.unreadCount || 0), 0);
  }
}

export async function getBackendMode() {
  return await detectMode();
}

// ─────────────────────────────────────────────────────────────────────
// Per-seat closure, group governance, and thread erasure
//
// Everything below operates on the SEAT (`main_message_participants`) rather
// than the thread, because that is where "one side left" and "who runs this
// group" actually live. The one exception is `purgeThread`, which is the only
// operation in this model that destroys history.
// ─────────────────────────────────────────────────────────────────────

/**
 * Close or reopen one participant's seat.
 *
 * Closing hides the thread from that person's rail and badge; it changes
 * nothing for anyone else and is never announced. Passing `closedAt: null`
 * reopens it with the full history still attached.
 */
export async function setSeatClosed({ threadId, userId, closedAt }) {
  const mode = await detectMode();
  const stamp = closedAt === null ? null : (closedAt || new Date().toISOString());

  if (mode === "file") {
    const state = await loadFileState();
    const seat = state.participants.find(
      (row) => String(row.threadId) === String(threadId) && Number(row.userId) === Number(userId)
    );
    if (!seat) return null;
    seat.closedAt = stamp;
    await saveFileState(state);
    return { threadId, userId, closedAt: stamp };
  }

  const { data, error } = await supabase
    .from("main_message_participants")
    .update({ closed_at: stamp })
    .eq("thread_id", threadId)
    .eq("user_id", userId)
    .select("thread_id, user_id, closed_at")
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

/**
 * Reopen every closed seat on a thread.
 *
 * Called on delivery: a message arriving in a thread someone had closed
 * brings it back to their rail with the whole history, rather than being
 * dropped into a conversation they can no longer see. Best-effort — the
 * message is already stored, and failing here must not fail the send.
 */
export async function reopenAllSeats(threadId, { closedBefore = null } = {}) {
  // `closedBefore` is when the delivery began. Only closures that already
  // existed then are cleared: a close made after the message was sent — by the
  // recipient, or by the sender right after sending — must not be undone when
  // this best-effort reopen lands late.
  const cutoff = closedBefore ? new Date(closedBefore).toISOString() : null;
  const mode = await detectMode();
  if (mode === "file") {
    const state = await loadFileState();
    let touched = 0;
    for (const row of state.participants) {
      if (String(row.threadId) !== String(threadId) || !row.closedAt) continue;
      if (cutoff && !(new Date(row.closedAt).toISOString() < cutoff)) continue;
      row.closedAt = null;
      touched += 1;
    }
    if (touched) await saveFileState(state);
    return touched;
  }

  let query = supabase
    .from("main_message_participants")
    .update({ closed_at: null })
    .eq("thread_id", threadId)
    .not("closed_at", "is", null);
  if (cutoff) query = query.lt("closed_at", cutoff);
  const { data, error } = await query.select("user_id");
  if (error) throw error;
  return (data || []).length;
}

/** Every seat on a thread, closure and role included. Ignores the rail filter. */
export async function listSeats(threadId) {
  const mode = await detectMode();
  if (mode === "file") {
    const state = await loadFileState();
    return state.participants
      .filter((row) => String(row.threadId) === String(threadId))
      .map((row) => ({
        thread_id: row.threadId,
        user_id: Number(row.userId),
        joined_at: row.joinedAt || null,
        last_read_at: row.lastReadAt || null,
        closed_at: row.closedAt || null,
        role: row.role || "member",
      }));
  }

  const { data, error } = await supabase
    .from("main_message_participants")
    .select("thread_id, user_id, joined_at, last_read_at, closed_at, role")
    .eq("thread_id", threadId);
  if (error) throw error;
  return data || [];
}

/** One seat, or null when the user is not a participant. */
export async function getSeat(threadId, userId) {
  const seats = await listSeats(threadId);
  return seats.find((row) => Number(row.user_id) === Number(userId)) || null;
}

/** The bare thread row, with no participant scoping. */
export async function getThreadRow(threadId) {
  const mode = await detectMode();
  if (mode === "file") {
    const state = await loadFileState();
    return state.threads.find((row) => String(row.id) === String(threadId)) || null;
  }

  const { data, error } = await supabase
    .from("main_message_threads")
    .select("id, kind, title, meta, created_at, updated_at")
    .eq("id", threadId)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

/** Seat someone on a thread. Used by group invites. */
export async function addParticipants(threadId, userIds = [], options = {}) {
  const mode = await detectMode();
  if (mode === "file") {
    const state = await loadFileState();
    const now = new Date().toISOString();
    const existing = new Set(
      state.participants
        .filter((row) => String(row.threadId) === String(threadId))
        .map((row) => Number(row.userId))
    );
    for (const raw of userIds) {
      const userId = Number(raw);
      if (!Number.isFinite(userId)) continue;
      if (existing.has(userId)) {
        const seat = state.participants.find(
          (row) => String(row.threadId) === String(threadId) && Number(row.userId) === userId
        );
        if (seat) seat.closedAt = null;
        continue;
      }
      state.participants.push({
        threadId,
        userId,
        joinedAt: now,
        lastReadAt: now,
        closedAt: null,
        role: options.roleByUserId?.[String(userId)] || options.role || "member",
      });
    }
    await saveFileState(state);
    return listSeats(threadId);
  }

  return addParticipantsInDb(threadId, userIds, options);
}

/** Change one member's group role. */
export async function setParticipantRole({ threadId, userId, role }) {
  const mode = await detectMode();
  if (mode === "file") {
    const state = await loadFileState();
    const seat = state.participants.find(
      (row) => String(row.threadId) === String(threadId) && Number(row.userId) === Number(userId)
    );
    if (!seat) return null;
    seat.role = role;
    await saveFileState(state);
    return { thread_id: threadId, user_id: Number(userId), role };
  }

  const { data, error } = await supabase
    .from("main_message_participants")
    .update({ role })
    .eq("thread_id", threadId)
    .eq("user_id", userId)
    .select("thread_id, user_id, role")
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

/** Remove a seat entirely — leaving a group, as opposed to closing a DM. */
export async function removeParticipant({ threadId, userId }) {
  const mode = await detectMode();
  if (mode === "file") {
    const state = await loadFileState();
    const before = state.participants.length;
    state.participants = state.participants.filter(
      (row) => !(String(row.threadId) === String(threadId) && Number(row.userId) === Number(userId))
    );
    await saveFileState(state);
    return before !== state.participants.length;
  }

  const { error } = await supabase
    .from("main_message_participants")
    .delete()
    .eq("thread_id", threadId)
    .eq("user_id", userId);
  if (error) throw error;
  return true;
}

/** Rename a thread or rewrite its meta (group avatar, description). */
export async function updateThread({ threadId, title, meta }) {
  const patch = {};
  if (title !== undefined) patch.title = title;
  if (meta !== undefined) patch.meta = meta;
  if (Object.keys(patch).length === 0) return getThreadRow(threadId);

  const mode = await detectMode();
  if (mode === "file") {
    const state = await loadFileState();
    const thread = state.threads.find((row) => String(row.id) === String(threadId));
    if (!thread) return null;
    Object.assign(thread, patch, { updatedAt: new Date().toISOString() });
    await saveFileState(state);
    return thread;
  }

  const { data, error } = await supabase
    .from("main_message_threads")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", threadId)
    .select("id, kind, title, meta, created_at, updated_at")
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

/**
 * Every message on a thread, unpaginated — the input to attachment erasure.
 *
 * Only `purgeThread` calls this. Nothing user-facing may, because it has no
 * limit: it exists to enumerate storage objects before they are destroyed.
 */
export async function listAllMessagesForPurge(threadId) {
  const mode = await detectMode();
  if (mode === "file") {
    const state = await loadFileState();
    return state.messages
      .filter((row) => String(row.threadId) === String(threadId))
      .map((row) => ({ id: row.id, meta: row.meta || {}, attachments: row.attachments || null }));
  }

  const { data, error } = await supabase
    .from("main_messages")
    .select("id, meta, attachments")
    .eq("thread_id", threadId);
  if (error) throw error;
  return data || [];
}

/**
 * Destroy a thread: messages, seats, then the thread row.
 *
 * Deliberately explicit rather than leaning on ON DELETE CASCADE. The cascade
 * only covers the seats; the messages are deleted first so that a failure
 * part-way through leaves a thread with FEWER messages rather than a live
 * thread whose seats have vanished — the second shape is unrecoverable from
 * the UI, the first is just a shorter history.
 *
 * Storage objects are purged by the caller, which owns the bucket client.
 */
export async function purgeThread(threadId) {
  const mode = await detectMode();
  if (mode === "file") {
    const state = await loadFileState();
    state.messages = state.messages.filter((row) => String(row.threadId) !== String(threadId));
    state.participants = state.participants.filter((row) => String(row.threadId) !== String(threadId));
    state.threads = state.threads.filter((row) => String(row.id) !== String(threadId));
    await saveFileState(state);
    return true;
  }

  const { error: messageError } = await supabase
    .from("main_messages")
    .delete()
    .eq("thread_id", threadId);
  if (messageError) throw messageError;

  const { error: seatError } = await supabase
    .from("main_message_participants")
    .delete()
    .eq("thread_id", threadId);
  if (seatError) throw seatError;

  const { error: threadError } = await supabase
    .from("main_message_threads")
    .delete()
    .eq("id", threadId);
  if (threadError) throw threadError;

  return true;
}
