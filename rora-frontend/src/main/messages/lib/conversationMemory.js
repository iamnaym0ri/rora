import { nativeSessionBoundary } from "../../../platform/sessionBoundary.js";
import { PERSIST_KINDS, persistedConversations } from "./persistedConversations.js";

/**
 * The conversation list and the recent conversations of the account on
 * screen, kept in memory only (never stored). Coming back to Messages, or to a
 * conversation from someone's profile, shows them at once and refreshes
 * quietly, instead of two seconds of "Loading" after every return (8B device
 * test; owner: navigating should feel smooth). Nothing here marks anything
 * read: read credit waits for the conversation to be on screen and in sync.
 *
 * Every remembered conversation keeps everything it had loaded for the app
 * session (release 2.2.19q, list 01: "reopening a chat must not reload it"):
 * every "Load older" page, the server's paging answer ("Load older" asks from
 * its opaque `nextBefore`), the since cursor and where it was scrolled. Opening
 * it again shows it from here with no read at all, unless a gap happened since
 * it was last in sync: a realtime resync, the app coming back from the
 * background (`markGap`), or the list naming a newer message than it holds
 * (MessagesSection). A gap is one read of the newest page, merged in.
 * Closing or deleting a conversation forgets it (`forgetConversation`).
 *
 * Only the server's rows are kept. A message still sending belongs to the send
 * queue of the screen that sent it, and its durable journal brings it back
 * after a remount (MessagesSection's leftover send).
 *
 * Another account never reads it, and any session reset (logout, account
 * change, session end, restriction) forgets it.
 *
 * Refinement list 03 A4: what it remembers is also kept on the device
 * (persistedConversations, IndexedDB: the newest page of the 30 most recent
 * conversations, and the list) and comes back after a cold start (`hydrate`),
 * out of sync: opened, such a conversation shows at once and its gap read
 * merges in what changed. Logout, the account's removal and a restriction
 * clear the device copy.
 */
export const MEMORY_CONVERSATIONS = 30;
export const MEMORY_PAGE_ROWS = 40;

const serverRows = (rows) => (rows || []).filter((row) => row && !row.pending && !row.failed);

export function createConversationMemory({ conversations = MEMORY_CONVERSATIONS, persist = null } = {}) {
  let owner = null;
  let threads = null;
  let lookIntoReturn = null;
  let listPositions = new Map();
  let byThread = new Map();
  // Look Into conversations (refinement list 02 A6), by verse and thread: the
  // same rules as a Main conversation (`current` until a gap).
  let byLookInto = new Map();
  // Bumped by every gap (a realtime resync, the app resuming): a conversation
  // synced before it may have missed events while it was not open.
  let gapEpoch = 0;
  // A load that landed before its conversation was first remembered.
  let syncedBeforeRemembered = new Map();
  const forget = () => {
    owner = null;
    threads = null;
    lookIntoReturn = null;
    listPositions = new Map();
    byThread = new Map();
    byLookInto = new Map();
    syncedBeforeRemembered = new Map();
    gapEpoch += 1;
  };
  const owns = (userId) => userId != null && owner === String(userId);
  const claim = (userId) => {
    if (userId == null) return false;
    if (!owns(userId)) {
      forget();
      owner = String(userId);
    }
    return true;
  };
  return {
    // Two tab positions only: no duplicate names, rows or persistent content.
    listPosition(userId, tab) {
      const saved = owns(userId) ? listPositions.get(tab) : null;
      return saved ? { ...saved, anchor: saved.anchor ? { ...saved.anchor } : null } : null;
    },
    rememberListPosition(userId, tab, position) {
      if (!['dms', 'lookInto'].includes(tab) || !Number.isFinite(position?.scrollTop) || !claim(userId)) return;
      const anchor = position.anchor?.messageId && Number.isFinite(position.anchor.offset)
        ? { messageId: String(position.anchor.messageId), offset: position.anchor.offset } : null;
      listPositions.set(tab, { scrollTop: Math.max(0, position.scrollTop), anchor });
    },
    /** The remembered conversation list, or null. */
    threads: (userId) => (owns(userId) ? threads : null),
    /**
     * One remembered conversation: `rows` (server rows, oldest first), `paging`
     * (`{ pagination, sinceCursor }` or null), `scroll` (`{ fromBottom, anchor }`
     * or null) and `current` (true when no gap happened since it was last in
     * sync). Null when nothing is remembered.
     */
    conversation(userId, threadId) {
      const entry = owns(userId) && threadId != null ? byThread.get(String(threadId)) : null;
      return entry ? { rows: entry.rows, paging: entry.paging, scroll: entry.scroll, current: entry.epoch === gapEpoch,
        restored: entry.restored === true } : null;
    },
    rememberThreads(userId, list) {
      if (!claim(userId) || !list) return;
      threads = list;
      persist?.save(owner, PERSIST_KINDS.THREADS, "list", list);
    },
    rememberConversation(userId, threadId, rows, paging = null) {
      if (!claim(userId) || threadId == null || !rows) return;
      const key = String(threadId);
      const previous = byThread.get(key);
      byThread.delete(key);
      byThread.set(key, {
        rows: serverRows(rows),
        paging: paging ? { pagination: paging.pagination || null, sinceCursor: paging.sinceCursor || null } : null,
        scroll: previous?.scroll || null,
        epoch: previous ? previous.epoch : (syncedBeforeRemembered.get(key) ?? -1),
      });
      syncedBeforeRemembered.delete(key);
      while (byThread.size > conversations) byThread.delete(byThread.keys().next().value);
      const entry = byThread.get(key);
      persist?.save(owner, PERSIST_KINDS.MAIN, key, { rows: entry.rows, paging: entry.paging });
    },
    /** Where the conversation was scrolled when last on screen. */
    rememberScroll(userId, threadId, scroll) {
      const entry = owns(userId) && threadId != null ? byThread.get(String(threadId)) : null;
      if (!entry || !Number.isFinite(scroll?.fromBottom)) return;
      entry.scroll = { fromBottom: Math.max(0, scroll.fromBottom), anchor: scroll.anchor || null };
    },
    /** Its rows are what the server has now (a load or a gap read landed). */
    markSynced(userId, threadId) {
      if (!claim(userId) || threadId == null) return;
      const entry = byThread.get(String(threadId));
      if (entry) entry.epoch = gapEpoch;
      else syncedBeforeRemembered.set(String(threadId), gapEpoch);
    },
    /** A gap: every conversation not reread since may have missed events. */
    markGap(userId) {
      if (owns(userId)) gapEpoch += 1;
    },
    /** A conversation closed, deleted or left: nothing of it is kept. */
    forgetConversation(userId, threadId) {
      if (!owns(userId) || threadId == null) return;
      byThread.delete(String(threadId));
      syncedBeforeRemembered.delete(String(threadId));
      persist?.remove(owner, PERSIST_KINDS.MAIN, String(threadId));
    },
    /**
     * One remembered Look Into conversation (list 02 A6): `rows`, `extras`
     * (what its read told about it: `selfSubaccountId`, `sinceCursor`, `thread`)
     * and `current` (no gap since it was last in sync). Null when not kept.
     */
    lookIntoConversation(userId, key) {
      const entry = owns(userId) && key ? byLookInto.get(String(key)) : null;
      return entry ? { rows: entry.rows, extras: entry.extras, current: entry.epoch === gapEpoch, restored: entry.restored === true } : null;
    },
    /** Its rows as shown; `synced` when they are what the server has now. */
    rememberLookInto(userId, key, rows, extras = {}, { synced = false } = {}) {
      if (!claim(userId) || !key || !rows) return;
      const previous = byLookInto.get(String(key));
      byLookInto.delete(String(key));
      byLookInto.set(String(key), {
        rows: serverRows(rows),
        extras: { ...(previous?.extras || {}), ...extras },
        epoch: synced ? gapEpoch : (previous ? previous.epoch : -1),
      });
      while (byLookInto.size > conversations) byLookInto.delete(byLookInto.keys().next().value);
      const entry = byLookInto.get(String(key));
      persist?.save(owner, PERSIST_KINDS.LOOK_INTO, String(key), { rows: entry.rows, extras: entry.extras });
    },
    forgetLookInto(userId, key) {
      if (!owns(userId) || !key) return;
      byLookInto.delete(String(key));
      persist?.remove(owner, PERSIST_KINDS.LOOK_INTO, String(key));
    },
    /**
     * The list and every remembered conversation pass through `rewrite(value)`
     * (an own new picture's URL in place of the old one, list 03 A4); what
     * changed is kept on the device again.
     */
    rewrite(userId, rewriteValue) {
      if (!owns(userId) || typeof rewriteValue !== "function") return;
      if (threads) {
        const next = rewriteValue(threads);
        if (next !== threads && Array.isArray(next)) { threads = next; persist?.save(owner, PERSIST_KINDS.THREADS, "list", next); }
      }
      for (const [key, entry] of byThread) {
        const rows = rewriteValue(entry.rows);
        if (rows === entry.rows || !Array.isArray(rows)) continue;
        entry.rows = rows;
        persist?.save(owner, PERSIST_KINDS.MAIN, key, { rows: entry.rows, paging: entry.paging });
      }
      for (const [key, entry] of byLookInto) {
        const rows = rewriteValue(entry.rows);
        if (rows === entry.rows || !Array.isArray(rows)) continue;
        entry.rows = rows;
        persist?.save(owner, PERSIST_KINDS.LOOK_INTO, key, { rows: entry.rows, extras: entry.extras });
      }
    },
    /**
     * What the device kept (persistedConversations.load) comes back after a
     * cold start, older than anything this session remembered, and out of
     * sync (`restored`): never in place of what this session already holds.
     */
    hydrate(userId, kept) {
      if (!kept || !claim(userId)) return;
      if (!threads && Array.isArray(kept.threads) && kept.threads.length) threads = kept.threads;
      const restoredMain = new Map();
      for (const item of kept.main || []) {
        const key = String(item?.id ?? "");
        if (!key || byThread.has(key) || !Array.isArray(item.rows) || !item.rows.length) continue;
        restoredMain.set(key, { rows: serverRows(item.rows), paging: item.paging || null, scroll: null, epoch: -1, restored: true });
      }
      byThread = new Map([...restoredMain, ...byThread]);
      while (byThread.size > conversations) byThread.delete(byThread.keys().next().value);
      const restoredLookInto = new Map();
      for (const item of kept.lookInto || []) {
        const key = String(item?.id ?? "");
        if (!key || byLookInto.has(key) || !Array.isArray(item.rows) || !item.rows.length) continue;
        restoredLookInto.set(key, { rows: serverRows(item.rows), extras: item.extras || {}, epoch: -1, restored: true });
      }
      byLookInto = new Map([...restoredLookInto, ...byLookInto]);
      while (byLookInto.size > conversations) byLookInto.delete(byLookInto.keys().next().value);
    },
    // One exact detour, not a persistent history of private conversations.
    lookIntoReturn: (userId, token) => (
      owns(userId) && token && lookIntoReturn?.token === token ? lookIntoReturn : null
    ),
    rememberLookIntoReturn(userId, token, snapshot) {
      if (!claim(userId) || !token || !snapshot?.thread) return;
      lookIntoReturn = { ...snapshot, token, rows: serverRows(snapshot.rows) };
    },
    forgetLookIntoReturn() { lookIntoReturn = null; },
    forget,
  };
}

/** Forgets the memory on every session reset (logout, account change, session end). */
export function attachConversationMemoryBoundary(memory, boundary) {
  return boundary.onReset(() => memory.forget());
}

/**
 * After every session start for an account (each launch), what the device kept
 * for it comes back into `memory` (list 03 A4). One load per account and
 * session generation; an answer for an account no longer signed in is dropped.
 */
export function attachConversationMemoryHydration(memory, boundary, store) {
  let loading = null;
  const warm = (account) => {
    if (account == null || !store?.available?.()) return null;
    const generation = boundary.capture();
    if (loading && loading.account === String(account) && loading.generation === generation) return loading.promise;
    const promise = store.load(String(account)).then((kept) => {
      if (!boundary.current(generation) || String(boundary.account()) !== String(account)) return false;
      memory.hydrate(String(account), kept);
      return true;
    }).catch(() => false);
    loading = { account: String(account), generation, promise };
    return promise;
  };
  boundary.onReset(({ nextAccount } = {}) => { if (nextAccount != null) void warm(nextAccount); });
  return warm;
}

export const conversationMemory = createConversationMemory({ persist: persistedConversations });
attachConversationMemoryBoundary(conversationMemory, nativeSessionBoundary);
export const warmConversationMemory = attachConversationMemoryHydration(conversationMemory, nativeSessionBoundary, persistedConversations);
