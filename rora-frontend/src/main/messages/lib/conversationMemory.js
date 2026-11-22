import { nativeSessionBoundary } from "../../../platform/sessionBoundary.js";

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
 */
export const MEMORY_CONVERSATIONS = 30;
export const MEMORY_PAGE_ROWS = 40;

const serverRows = (rows) => (rows || []).filter((row) => row && !row.pending && !row.failed);

export function createConversationMemory({ conversations = MEMORY_CONVERSATIONS } = {}) {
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
      return entry ? { rows: entry.rows, paging: entry.paging, scroll: entry.scroll, current: entry.epoch === gapEpoch } : null;
    },
    rememberThreads(userId, list) {
      if (claim(userId) && list) threads = list;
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
    },
    /**
     * One remembered Look Into conversation (list 02 A6): `rows`, `extras`
     * (what its read told about it: `selfSubaccountId`, `sinceCursor`, `thread`)
     * and `current` (no gap since it was last in sync). Null when not kept.
     */
    lookIntoConversation(userId, key) {
      const entry = owns(userId) && key ? byLookInto.get(String(key)) : null;
      return entry ? { rows: entry.rows, extras: entry.extras, current: entry.epoch === gapEpoch } : null;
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
    },
    forgetLookInto(userId, key) {
      if (owns(userId) && key) byLookInto.delete(String(key));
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

export const conversationMemory = createConversationMemory();
attachConversationMemoryBoundary(conversationMemory, nativeSessionBoundary);
