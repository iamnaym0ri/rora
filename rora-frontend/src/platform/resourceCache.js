import { nativeSessionBoundary } from "./sessionBoundary.js";

/**
 * A small stale-while-revalidate cache for Main's read-mostly screens
 * (refinement list 02 A7; owner: "the hero images that load for all verses …
 * banner, pfp, background images"). Used by the Verse hub and Main profiles.
 *
 *  - Keyed per account: one account never reads another's entries.
 *  - Persisted across app restarts (localStorage, one item per entry), so the
 *    first frame after a cold start shows what was last seen.
 *  - A screen renders from it at once (`peek`), and revalidates a key at most
 *    once per 5 minutes (`due`), through the WebView cache's own
 *    `If-None-Match` (`cachedGet`): an unchanged answer only marks it checked. An invalidation (a realtime
 *    or own change the screen already hears of) makes keys due at once
 *    (`invalidate(prefix)`).
 *  - Cleared on logout, on the account going away, and on a restriction: the
 *    session boundary's reset with one of those reasons forgets that account's
 *    entries. A plain session start (every launch) keeps them.
 *  - Bounded: the oldest entries go first past 120 entries or about 2 MB.
 */

export const RESOURCE_FRESH_MS = 5 * 60 * 1000;
const PREFIX = "rora.resourceCache.v1:";
const MAX_ENTRIES = 120;
const MAX_BYTES = 2_000_000;
const FORGET_REASONS = new Set(["logout", "account_missing", "restricted"]);

function defaultStorage() {
  try { return typeof window !== "undefined" && window.localStorage ? window.localStorage : null; } catch { return null; }
}

export function createResourceCache({ storage = defaultStorage(), boundary = nativeSessionBoundary, freshMs = RESOURCE_FRESH_MS,
  maxEntries = MAX_ENTRIES, maxBytes = MAX_BYTES, now = () => Date.now() } = {}) {
  // In memory: every entry read or written this session ({ data, etag, savedAt,
  // checkedAt, stale }), by storage key; `null` marks a key known to be absent.
  const memory = new Map();
  const listeners = new Map();
  const inFlight = new Map();

  const storageKey = (account, key) => `${PREFIX}${account}:${key}`;
  const valid = (account, key) => account != null && String(account) !== "" && key;

  function readStored(full) {
    if (memory.has(full)) return memory.get(full);
    let entry = null;
    try {
      const raw = storage?.getItem(full);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === "object" && "data" in parsed) entry = parsed;
    } catch { entry = null; }
    memory.set(full, entry);
    return entry;
  }

  function storedKeys() {
    const keys = [];
    try {
      for (let i = 0; i < (storage?.length || 0); i += 1) {
        const key = storage.key(i);
        if (key && key.startsWith(PREFIX)) keys.push(key);
      }
    } catch { /* storage unavailable */ }
    return keys;
  }

  // Oldest first past the bounds; the entry just written is kept.
  function prune(keep) {
    const keys = storedKeys();
    let bytes = 0;
    const rows = keys.map((key) => {
      let raw = "";
      try { raw = storage.getItem(key) || ""; } catch { raw = ""; }
      bytes += key.length + raw.length;
      let savedAt = 0;
      try { savedAt = Number(JSON.parse(raw)?.savedAt) || 0; } catch { savedAt = 0; }
      return { key, size: key.length + raw.length, savedAt };
    }).sort((a, b) => a.savedAt - b.savedAt);
    let count = rows.length;
    for (const row of rows) {
      if (count <= maxEntries && bytes <= maxBytes) break;
      if (row.key === keep) continue;
      try { storage.removeItem(row.key); } catch { /* ignore */ }
      memory.delete(row.key);
      count -= 1;
      bytes -= row.size;
    }
  }

  function write(full, entry) {
    memory.set(full, entry);
    try {
      storage?.setItem(full, JSON.stringify(entry));
    } catch {
      // Full: make room once, then try again; failing that it stays in memory.
      prune(full);
      try { storage?.setItem(full, JSON.stringify(entry)); } catch { /* memory only */ }
    }
  }

  function emit(full) {
    for (const fn of listeners.get(full) || []) { try { fn(); } catch { /* keep going */ } }
  }

  const cache = {
    /** The cached entry (`{ data, etag, savedAt, checkedAt }`) or null. */
    peek(account, key) {
      if (!valid(account, key)) return null;
      return readStored(storageKey(account, key));
    },
    /** The cached data, or `fallback`. */
    data(account, key, fallback = null) {
      return cache.peek(account, key)?.data ?? fallback;
    },
    /** True when the key should be read again: nothing cached, invalidated, or checked over 5 minutes ago. */
    due(account, key) {
      const entry = cache.peek(account, key);
      return !entry || entry.stale === true || now() - (Number(entry.checkedAt) || 0) >= freshMs;
    },
    put(account, key, data, { etag = null } = {}) {
      if (!valid(account, key)) return;
      const at = now();
      const full = storageKey(account, key);
      write(full, { data, etag: etag || null, savedAt: at, checkedAt: at, stale: false });
      if (storedKeys().length > maxEntries) prune(full);
      emit(full);
    },
    /** An own change, written at once; it keeps the entry's check time and ETag. Nothing cached: nothing written. */
    update(account, key, updater) {
      const entry = cache.peek(account, key);
      if (!entry) return;
      const data = updater(entry.data);
      if (data === undefined) return;
      const full = storageKey(account, key);
      // The ETag stays: it names the server's copy from before the change, so a
      // server that applied the change answers with its new copy, not a 304.
      write(full, { ...entry, data, savedAt: now() });
      emit(full);
    },
    /** A 304: still current, checked now. */
    touch(account, key) {
      const entry = cache.peek(account, key);
      if (!entry) return;
      write(storageKey(account, key), { ...entry, checkedAt: now(), stale: false });
    },
    /** Every key of `account` (or of every account) starting with `prefix` is due now. */
    invalidate(prefix = "", account = null) {
      const head = account != null ? storageKey(account, prefix) : PREFIX;
      const keys = new Set([...memory.keys(), ...storedKeys()]);
      for (const full of keys) {
        if (!full.startsWith(head)) continue;
        if (account == null && !full.slice(PREFIX.length).split(":").slice(1).join(":").startsWith(prefix)) continue;
        const entry = readStored(full);
        if (entry) write(full, { ...entry, stale: true });
      }
    },
    remove(account, key) {
      if (!valid(account, key)) return;
      const full = storageKey(account, key);
      memory.set(full, null);
      try { storage?.removeItem(full); } catch { /* ignore */ }
      emit(full);
    },
    /** Every entry of `account` under `prefix` whose data `matches` goes (a block: list 02 correction). Returns how many. */
    forgetWhere(account, prefix = "", matches = () => true) {
      if (account == null || account === "") return 0;
      const head = storageKey(account, prefix);
      let count = 0;
      for (const full of new Set([...memory.keys(), ...storedKeys()])) {
        if (!full.startsWith(head)) continue;
        const entry = readStored(full);
        if (!entry || !matches(entry.data, full.slice(`${PREFIX}${account}:`.length))) continue;
        memory.set(full, null);
        try { storage?.removeItem(full); } catch { /* ignore */ }
        emit(full);
        count += 1;
      }
      return count;
    },
    /**
     * Every entry of `account` passes through `rewrite(data, key)`; one it
     * changes (returns another value) is written at once, keeping its ETag (an
     * own change, list 03 A4: a new picture's URL everywhere the old one was).
     * Returns how many changed.
     */
    rewrite(account, rewriteData) {
      if (account == null || account === "" || typeof rewriteData !== "function") return 0;
      const head = `${PREFIX}${account}:`;
      let count = 0;
      for (const full of new Set([...memory.keys(), ...storedKeys()])) {
        if (!full.startsWith(head)) continue;
        const entry = readStored(full);
        if (!entry) continue;
        const data = rewriteData(entry.data, full.slice(head.length));
        if (data === entry.data || data === undefined) continue;
        write(full, { ...entry, data, savedAt: now() });
        emit(full);
        count += 1;
      }
      return count;
    },
    forgetAccount(account) {
      if (account == null || account === "") return;
      const head = `${PREFIX}${account}:`;
      for (const full of new Set([...memory.keys(), ...storedKeys()])) {
        if (!full.startsWith(head)) continue;
        memory.delete(full);
        try { storage?.removeItem(full); } catch { /* ignore */ }
      }
    },
    clear() {
      memory.clear();
      for (const full of storedKeys()) { try { storage.removeItem(full); } catch { /* ignore */ } }
    },
    subscribe(account, key, fn) {
      if (!valid(account, key)) return () => {};
      const full = storageKey(account, key);
      const set = listeners.get(full) || new Set();
      set.add(fn);
      listeners.set(full, set);
      return () => { set.delete(fn); if (set.size === 0) listeners.delete(full); };
    },
    /**
     * Revalidates `key` when due (or `force`): `load({ etag })` answers
     * `{ status: 304 }` or `{ data, etag }`. One load per key at a time; the
     * answer is written unless the session changed meanwhile. Resolves to the
     * entry, or null when nothing was read.
     */
    async revalidate(account, key, load, { force = false } = {}) {
      if (!valid(account, key) || (!force && !cache.due(account, key))) return null;
      const full = storageKey(account, key);
      if (inFlight.has(full)) return inFlight.get(full);
      const generation = boundary?.capture?.();
      const entry = cache.peek(account, key);
      const run = (async () => {
        const answer = await load({ etag: entry?.etag || null });
        if (boundary && !boundary.current(generation)) return null;
        if (answer?.status === 304 && entry) { cache.touch(account, key); return cache.peek(account, key); }
        if (answer && "data" in answer) { cache.put(account, key, answer.data, { etag: answer.etag }); return cache.peek(account, key); }
        return null;
      })();
      inFlight.set(full, run);
      try { return await run; } finally { inFlight.delete(full); }
    },
  };

  boundary?.onReset?.(({ previousAccount, reason } = {}) => {
    memory.clear();
    if (FORGET_REASONS.has(reason)) cache.forgetAccount(previousAccount);
  });
  return cache;
}

/** Two ETags name the same answer (weak comparison, as the server's If-None-Match check). */
export function sameEtag(a, b) {
  if (!a || !b) return false;
  return String(a).trim().replace(/^W\//, "") === String(b).trim().replace(/^W\//, "");
}

/**
 * A revalidated GET through the app's axios. The request carries no
 * validator of its own: the WebView's HTTP cache keeps each such answer
 * (`Cache-Control: private, no-cache`, revalidatedJson.js) and sends its tag
 * as `If-None-Match` itself, so the wire still answers 304 when nothing
 * changed, and hands the kept body back as a 200 with that same tag. An
 * answer whose tag is `etag` (the caller's kept copy) is passed back as
 * `{ status: 304 }`, so the caller keeps its object as before.
 *
 * List 04 follow-up 1 (A16, 23 Nov): an `If-None-Match` set by script makes
 * the request a cache validation, and the WebView then skips its preflight
 * cache: every thread-list, Look Into and settings read paid an OPTIONS round
 * trip despite `Access-Control-Max-Age: 600` (in-page A/B on one URL: 3 of 3
 * preflighted with it, 1 of 3 without; the wire was 304 both ways).
 */
export async function cachedGet(request, url, { etag = null, params, signal, timeout } = {}) {
  const res = await request.get(url, {
    params,
    signal,
    ...(timeout ? { timeout } : {}),
    validateStatus: (status) => (status >= 200 && status < 300) || status === 304,
  });
  if (res.status === 304) return { status: 304 };
  const header = res.headers?.etag ?? (typeof res.headers?.get === "function" ? res.headers.get("etag") : null);
  if (etag && sameEtag(header, etag)) return { status: 304 };
  return { status: res.status, data: res.data, etag: header || null };
}

/**
 * A read the cache answers when nothing changed (refinement list 03 part 2:
 * the thread list, settings and the Look Into list carry ETags now). An
 * answer with the kept entry's ETag (the WebView cache's 304, see cachedGet)
 * hands back the kept data (and marks it checked), a 200 with another tag is
 * kept with its new tag. An answer without an
 * ETag (a server from before) is kept without one, so the next read is a
 * plain read as before. `freshMs`: a copy checked with the server that
 * recently (by any reader) answers without a request (a timed poll that
 * another reader's poll just covered). Returns the data.
 */
export async function readThrough(request, account, key, url, { params, signal, timeout, freshMs = 0, now = Date.now, cache = resourceCache } = {}) {
  const usable = account != null && account !== "" && key;
  const kept = usable ? cache.peek(account, key) : null;
  if (kept && freshMs > 0 && now() - (Number(kept.checkedAt) || 0) < freshMs && kept.stale !== true) return kept.data;
  const answer = await cachedGet(request, url, { etag: kept?.data !== undefined ? kept?.etag : null, params, signal, timeout });
  if (answer.status === 304) {
    if (kept) { cache.touch(account, key); return kept.data; }
    // A 304 with nothing kept (another tab's copy went): read it whole.
    const whole = await cachedGet(request, url, { params, signal, timeout });
    if (usable && whole.status !== 304) cache.put(account, key, whole.data, { etag: whole.etag || null });
    return whole.data ?? null;
  }
  if (usable) cache.put(account, key, answer.data, { etag: answer.etag || null });
  return answer.data ?? null;
}

export const resourceCache = createResourceCache();
export default resourceCache;
