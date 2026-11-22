import { nativeSessionBoundary } from "../../../platform/sessionBoundary.js";

/**
 * Recent DM history across app restarts (refinement list 03 A4; owner: "we
 * want the server to deal with the real meat of the platform instead of just
 * serving repeated photos or history").
 *
 * conversationMemory keeps what the app session loaded; this keeps, in
 * IndexedDB, the newest page (PERSIST_ROWS messages) of the PERSIST_CONVERSATIONS
 * most recent Main and Look Into conversations, and the conversation list, of
 * the account signed in. After a cold start they are put back into
 * conversationMemory as out of sync (a gap): a conversation opens on them at
 * once, and its gap read (the newest page from the server, authoritative for
 * every row it covers) merges in what changed meanwhile: new messages,
 * edits, deletes, unsends and moderation removals.
 *
 *  - Per account: one account never reads another's entries.
 *  - Cleared for an account on logout, its removal (account_missing) and a
 *    restriction; a plain session start (every launch) keeps them.
 *  - Only the server's rows (never a send on its way), written a moment after
 *    they change (one write per conversation per burst).
 *  - Nothing here is required: without IndexedDB, or on any storage error, the
 *    app reads from the server as before.
 */
export const PERSIST_ROWS = 50;
export const PERSIST_CONVERSATIONS = 30;
const DB_NAME = "rora.dmHistory.v1";
const STORE = "entries";
const SEP = "\u0001";
const FORGET_REASONS = new Set(["logout", "account_missing", "restricted"]);
export const PERSIST_KINDS = Object.freeze({ THREADS: "threads", MAIN: "main", LOOK_INTO: "lookInto" });

const serverRows = (rows) => (rows || []).filter((row) => row && !row.pending && !row.failed);

/** The newest `limit` server rows (oldest first) and the paging that goes with them. */
export function newestPage(rows, paging = null, limit = PERSIST_ROWS) {
  const kept = serverRows(rows);
  const page = kept.slice(-limit);
  const trimmed = kept.length > page.length;
  const oldest = page[0];
  // Where "Load older" asks from: the server's `<created_at>|<id>` cursor of the
  // oldest row kept, when rows older than it exist (trimmed here, or more on the server).
  const hasMore = Boolean(trimmed || paging?.pagination?.hasMore);
  const pagination = paging?.pagination || trimmed
    ? { ...(paging?.pagination || {}), hasMore, nextBefore: hasMore && oldest?.createdAt && oldest?.id != null ? `${oldest.createdAt}|${oldest.id}` : null }
    : null;
  return { rows: page, paging: paging || trimmed ? { pagination, sinceCursor: paging?.sinceCursor || null } : null };
}

export function createPersistedConversations({ indexedDB = globalThis.indexedDB, boundary = nativeSessionBoundary,
  delayMs = 600, conversations = PERSIST_CONVERSATIONS, rows = PERSIST_ROWS, now = () => Date.now(),
  schedule = (fn, ms) => setTimeout(fn, ms), unschedule = (id) => clearTimeout(id) } = {}) {
  let dbPromise = null;
  // Writes waiting to go, by entry key: { timer, account, value }.
  const pending = new Map();
  const entryKey = (account, kind, id) => `${account}${SEP}${kind}${SEP}${id}`;
  const valid = (account) => account != null && String(account) !== "";

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      if (!indexedDB) { resolve(null); return; }
      let request;
      try { request = indexedDB.open(DB_NAME, 1); } catch { resolve(null); return; }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "key" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    });
    return dbPromise;
  }

  async function run(mode, work) {
    const db = await open();
    if (!db) return null;
    return new Promise((resolve) => {
      let result = null;
      let tx;
      try { tx = db.transaction(STORE, mode); } catch { resolve(null); return; }
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
      try { result = work(tx.objectStore(STORE)) ?? null; } catch { try { tx.abort(); } catch { /* aborted */ } }
    });
  }

  const range = (account) => IDBKeyRange.bound(`${account}${SEP}`, `${account}${SEP}￿`);

  function readAll(account) {
    return run("readonly", (store) => {
      const out = { list: [] };
      const request = store.getAll(range(account));
      request.onsuccess = () => { out.list = request.result || []; };
      return out;
    }).then((out) => out?.list || []);
  }

  // Past PERSIST_CONVERSATIONS of one kind, the least recently saved go.
  function prune(store, account, kind) {
    const request = store.getAll(range(account));
    request.onsuccess = () => {
      const same = (request.result || []).filter((entry) => entry.kind === kind).sort((a, b) => b.savedAt - a.savedAt);
      for (const entry of same.slice(conversations)) store.delete(entry.key);
    };
  }

  function flush(key) {
    const job = pending.get(key);
    if (!job) return;
    pending.delete(key);
    void run("readwrite", (store) => {
      store.put(job.value);
      if (job.value.kind !== PERSIST_KINDS.THREADS) prune(store, job.account, job.value.kind);
    });
  }

  const persisted = {
    available: () => Boolean(indexedDB),
    /** Everything kept for `account`: `{ threads, main: [{ id, rows, paging }], lookInto: [{ id, rows, extras }] }`. */
    async load(account) {
      const empty = { threads: null, main: [], lookInto: [] };
      if (!valid(account)) return empty;
      try {
        const entries = await readAll(String(account));
        const out = { threads: null, main: [], lookInto: [] };
        for (const entry of entries.sort((a, b) => a.savedAt - b.savedAt)) {
          if (entry.account !== String(account)) continue;
          if (entry.kind === PERSIST_KINDS.THREADS) out.threads = Array.isArray(entry.list) ? entry.list : null;
          else if (entry.kind === PERSIST_KINDS.MAIN) out.main.push({ id: entry.id, rows: entry.rows || [], paging: entry.paging || null });
          else if (entry.kind === PERSIST_KINDS.LOOK_INTO) out.lookInto.push({ id: entry.id, rows: entry.rows || [], extras: entry.extras || {} });
        }
        return out;
      } catch {
        return empty;
      }
    },
    /** Kept a moment after the last change (one write per burst). */
    save(account, kind, id, value) {
      if (!valid(account) || id == null || !indexedDB) return;
      const key = entryKey(String(account), kind, String(id));
      const job = pending.get(key);
      if (job) unschedule(job.timer);
      const entry = { key, account: String(account), kind, id: String(id), savedAt: now() };
      if (kind === PERSIST_KINDS.THREADS) entry.list = (value || []).slice(0, 200);
      else {
        const page = newestPage(value?.rows, value?.paging || null, rows);
        entry.rows = page.rows;
        if (kind === PERSIST_KINDS.MAIN) entry.paging = page.paging;
        else entry.extras = value?.extras || {};
      }
      pending.set(key, { account: String(account), value: entry, timer: schedule(() => flush(key), delayMs) });
    },
    remove(account, kind, id) {
      if (!valid(account) || id == null || !indexedDB) return;
      const key = entryKey(String(account), kind, String(id));
      const job = pending.get(key);
      if (job) { unschedule(job.timer); pending.delete(key); }
      void run("readwrite", (store) => { store.delete(key); });
    },
    /** Everything of `account` goes, written or still waiting. */
    forgetAccount(account) {
      if (!valid(account) || !indexedDB) return Promise.resolve();
      for (const [key, job] of pending) {
        if (job.account !== String(account)) continue;
        unschedule(job.timer);
        pending.delete(key);
      }
      return run("readwrite", (store) => { store.delete(range(String(account))); });
    },
    /** Writes still waiting go now (tests, and the app going to the background). */
    flushAll() { for (const key of [...pending.keys()]) flush(key); },
  };

  boundary?.onReset?.(({ previousAccount, reason } = {}) => {
    if (FORGET_REASONS.has(reason)) void persisted.forgetAccount(previousAccount);
  });
  return persisted;
}

export const persistedConversations = createPersistedConversations();
// The app going to the background may be the last chance to write (Android can
// end the process there): what is waiting goes now.
if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
  document.addEventListener("visibilitychange", () => { if (document.hidden) persistedConversations.flushAll(); });
}
