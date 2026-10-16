import { nativeSessionBoundary } from "../../../platform/sessionBoundary.js";

/**
 * The conversation list and the recent conversations of the account on
 * screen, kept in memory only (never stored). Coming back to Messages, or to a
 * conversation from someone's profile, shows them at once and refreshes
 * quietly, instead of two seconds of "Loading" after every return (8B device
 * test; owner: navigating should feel smooth). Nothing here marks anything
 * read: read credit still waits for a real load.
 *
 * The conversation open last keeps everything it had loaded: every "Load
 * older" page, the server's paging answer ("Load older" asks from its opaque
 * `nextBefore`) and the since cursor. A profile opened from a conversation
 * unmounts Messages, and the way back found only the newest 40 messages: the
 * older pages were gone and so was the place being read (iPhone, 8B Main
 * closure). Every other remembered conversation keeps its newest page and no
 * paging, so opening it is an opening load that asks the server where its
 * history ends (no cursor is ever made up here), and memory holds what was on
 * screen plus at most a page for each recent conversation.
 *
 * Only the server's rows are kept. A message still sending belongs to the send
 * queue of the screen that sent it, and its durable journal brings it back
 * after a remount (MessagesSection's leftover send).
 *
 * Another account never reads it, and any session reset (logout, account
 * change, session end, restriction) forgets it.
 */
export const MEMORY_CONVERSATIONS = 12;
export const MEMORY_PAGE_ROWS = 40;

const serverRows = (rows) => (rows || []).filter((row) => row && !row.pending && !row.failed);

export function createConversationMemory({ conversations = MEMORY_CONVERSATIONS, pageRows = MEMORY_PAGE_ROWS } = {}) {
  let owner = null;
  let threads = null;
  let lookIntoReturn = null;
  let listPositions = new Map();
  let byThread = new Map();
  const forget = () => {
    owner = null;
    threads = null;
    lookIntoReturn = null;
    listPositions = new Map();
    byThread = new Map();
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
     * One remembered conversation: `rows` (server rows, oldest first) and
     * `paging` (`{ pagination, sinceCursor }`) when it is the one open last
     * and comes back whole, else null. Null when nothing is remembered.
     */
    conversation: (userId, threadId) => (
      owns(userId) && threadId != null ? byThread.get(String(threadId)) || null : null
    ),
    rememberThreads(userId, list) {
      if (claim(userId) && list) threads = list;
    },
    rememberConversation(userId, threadId, rows, paging = null) {
      if (!claim(userId) || threadId == null || !rows) return;
      const key = String(threadId);
      let last = null;
      for (const remembered of byThread.keys()) last = remembered;
      if (last !== null && last !== key) {
        // The conversation open before this one: its newest page, no paging.
        const previous = byThread.get(last);
        byThread.set(last, { rows: previous.rows.slice(-pageRows), paging: null });
      }
      byThread.delete(key);
      byThread.set(key, {
        rows: serverRows(rows),
        paging: paging ? { pagination: paging.pagination || null, sinceCursor: paging.sinceCursor || null } : null,
      });
      while (byThread.size > conversations) byThread.delete(byThread.keys().next().value);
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
