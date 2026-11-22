import { isNativeTrial } from './native.js';
import { nativeSessionBoundary } from './sessionBoundary.js';

/**
 * Refinement list 02 follow-up (owner, 22 Nov 2026). In the app the WebView's own HTTP cache does not serve Rora's
 * media after a relaunch (iPhone, Web Inspector: every response from the network, although the URLs are stable and
 * marked `immutable`). So the app keeps what it has seen itself.
 *
 *  - Only answers whose `Cache-Control` says `immutable` with a `max-age`, and never `no-store`.
 *  - Keyed by URL and scoped per account: one account never reads another's entries, public ones included.
 *  - Honours the server's max-age, capped at 1 day for a private answer and 7 days for a public one.
 *  - Bounded (about 150 MB): the least recently used go first.
 *  - Cleared for an account on logout, a restriction and the account going away (the session boundary's reset with
 *    one of those reasons). A plain launch or an account switch keeps each account's own entries.
 *  - A refused re-check (404/410) drops the entry. An answer of the wrong kind (a video asked for as a picture) is
 *    remembered without its bytes, so it is not fetched again only to be refused.
 *
 * The core is pure (the storage is handed in), so it runs under node. In the app the storage is CacheStorage under
 * the app's own origin (capacitor://app.rorasocial.com on iOS, https://localhost on Android: both secure contexts):
 * each body is a Response under a synthetic key, and the index (account, URL, type, size, expiry, last use) is one
 * JSON entry beside them, written a moment after it changes.
 */

export const MEDIA_CACHE_MAX_BYTES = 150 * 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;
export const PRIVATE_MAX_MS = DAY_MS;
export const PUBLIC_MAX_MS = 7 * DAY_MS;
const FORGET_REASONS = new Set(['logout', 'account_missing', 'restricted']);
const PERSIST_DELAY_MS = 400;

/** How long an answer may be kept, or 0 when it must not be. */
export function cacheLifetimeMs(cacheControl) {
  const value = String(cacheControl || '').toLowerCase();
  if (!value || /(^|,)\s*no-store\s*(,|$)/.test(value) || !/(^|,)\s*immutable\s*(,|$)/.test(value)) return 0;
  const match = /(?:^|,)\s*max-age\s*=\s*(\d+)/.exec(value);
  if (!match) return 0;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  const cap = /(^|,)\s*private\s*(,|$)/.test(value) ? PRIVATE_MAX_MS : PUBLIC_MAX_MS;
  return Math.min(seconds * 1000, cap);
}

export function createPersistentMediaCache({ backend, boundary = null, now = () => Date.now(), maxBytes = MEDIA_CACHE_MAX_BYTES,
  persistDelayMs = PERSIST_DELAY_MS, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (id) => clearTimeout(id) } = {}) {
  const index = new Map();
  let loading = null;
  let persistTimer = null;
  let dirty = false;

  const keyOf = (account, url) => `${account}|${url}`;
  const currentAccount = () => {
    const account = boundary?.account?.();
    return account == null || account === '' ? null : String(account);
  };
  const ready = () => {
    if (!loading) {
      loading = Promise.resolve(backend.readIndex()).then((rows) => {
        for (const row of Array.isArray(rows) ? rows : []) {
          if (row && typeof row.key === 'string' && !index.has(row.key)) index.set(row.key, row);
        }
      }, () => {});
    }
    return loading;
  };
  const persistNow = async () => {
    persistTimer = null;
    if (!dirty) return;
    dirty = false;
    try { await backend.writeIndex([...index.values()]); } catch { dirty = true; }
  };
  const schedulePersist = () => {
    dirty = true;
    if (persistTimer != null) return;
    persistTimer = setTimer(() => { void persistNow(); }, persistDelayMs);
  };
  const removeKeys = async (keys) => {
    if (!keys.length) return;
    for (const key of keys) index.delete(key);
    schedulePersist();
    try { await backend.deleteBodies(keys); } catch { /* an orphaned body is dropped with its account */ }
  };
  const totalBytes = () => [...index.values()].reduce((sum, row) => sum + (row.size || 0), 0);
  const evict = async () => {
    let total = totalBytes();
    if (total <= maxBytes) return;
    const victims = [];
    for (const row of [...index.values()].sort((a, b) => a.lastUsed - b.lastUsed)) {
      if (total <= maxBytes) break;
      victims.push(row.key);
      total -= row.size || 0;
    }
    await removeKeys(victims);
  };

  const cache = {
    /** What this account kept for `url`: `{ blob, type }`, `{ negative: true, type }`, or null. */
    async get(url) {
      const account = currentAccount();
      if (!account) return null;
      await ready();
      if (currentAccount() !== account) return null;
      const key = keyOf(account, url);
      const row = index.get(key);
      if (!row) return null;
      if (row.expiresAt <= now()) { await removeKeys([key]); return null; }
      row.lastUsed = now();
      schedulePersist();
      if (row.negative) return { negative: true, type: row.type };
      let blob = null;
      try { blob = await backend.readBody(key); } catch { blob = null; }
      if (!blob) { await removeKeys([key]); return null; }
      return { blob, type: row.type || blob.type || '' };
    },
    /** Keeps an answer that may be kept. Returns whether it was stored. */
    async put(url, blob, { cacheControl = '', type = '' } = {}) {
      const account = currentAccount();
      const lifetime = cacheLifetimeMs(cacheControl);
      const size = Number(blob?.size) || 0;
      if (!account || !lifetime || !blob || size <= 0 || size > maxBytes / 4) return false;
      await ready();
      if (currentAccount() !== account) return false;
      const key = keyOf(account, url);
      const at = now();
      try { await backend.writeBody(key, blob, type || blob.type || ''); } catch { return false; }
      if (currentAccount() !== account) { await removeKeys([key]); return false; }
      index.set(key, { key, account, url, type: type || blob.type || '', size, savedAt: at, expiresAt: at + lifetime, lastUsed: at });
      schedulePersist();
      await evict();
      return true;
    },
    /** Remembers, without bytes, that `url` answers with this kind (so a mismatched ask is refused at once). */
    async putNegative(url, { cacheControl = '', type = '' } = {}) {
      const account = currentAccount();
      const lifetime = cacheLifetimeMs(cacheControl);
      if (!account || !lifetime || !type) return false;
      await ready();
      if (currentAccount() !== account) return false;
      const at = now();
      const key = keyOf(account, url);
      index.set(key, { key, account, url, type, size: 0, negative: true, savedAt: at, expiresAt: at + lifetime, lastUsed: at });
      schedulePersist();
      return true;
    },
    /** The server refused this object now (removed, restricted): forget it for this account. */
    async drop(url) {
      const account = currentAccount();
      if (!account) return;
      await ready();
      await removeKeys([keyOf(account, url)]);
    },
    /** Forgets everything one account kept. */
    async clearAccount(account) {
      if (account == null || account === '') return;
      await ready();
      await removeKeys([...index.values()].filter((row) => row.account === String(account)).map((row) => row.key));
      await persistNow();
    },
    usage(account = null) {
      const rows = [...index.values()].filter((row) => account == null || row.account === String(account));
      return { entries: rows.length, bytes: rows.reduce((sum, row) => sum + (row.size || 0), 0) };
    },
    flush: () => { if (persistTimer != null) { clearTimer(persistTimer); persistTimer = null; } return persistNow(); },
    ready,
  };
  boundary?.onReset?.(({ previousAccount, reason } = {}) => {
    if (previousAccount != null && FORGET_REASONS.has(reason)) void cache.clearAccount(previousAccount);
  });
  return cache;
}

/** A storage that lives in memory (tests). */
export function createMemoryMediaBackend() {
  const bodies = new Map();
  let savedIndex = [];
  return {
    bodies,
    get savedIndex() { return savedIndex; },
    readIndex: async () => savedIndex.map((row) => ({ ...row })),
    writeIndex: async (rows) => { savedIndex = rows.map((row) => ({ ...row })); },
    readBody: async (key) => bodies.get(key) || null,
    writeBody: async (key, blob) => { bodies.set(key, blob); },
    deleteBodies: async (keys) => { for (const key of keys) bodies.delete(key); },
  };
}

/** CacheStorage under the app's own origin: bodies under synthetic keys, the index as one JSON entry. */
export function createCacheStorageMediaBackend({ caches: storage = globalThis.caches, name = 'rora-media-v1' } = {}) {
  const BASE = 'https://rora-media.cache/';
  const bodyRequest = (key) => `${BASE}b/${encodeURIComponent(key)}`;
  const INDEX = `${BASE}index.json`;
  const open = () => storage.open(name);
  return {
    async readIndex() {
      const response = await (await open()).match(INDEX);
      if (!response) return [];
      try { const rows = await response.json(); return Array.isArray(rows) ? rows : []; } catch { return []; }
    },
    async writeIndex(rows) {
      await (await open()).put(INDEX, new Response(JSON.stringify(rows), { headers: { 'Content-Type': 'application/json' } }));
    },
    async readBody(key) {
      const response = await (await open()).match(bodyRequest(key));
      return response ? response.blob() : null;
    },
    async writeBody(key, blob, type) {
      await (await open()).put(bodyRequest(key), new Response(blob, { headers: { 'Content-Type': type || 'application/octet-stream' } }));
    },
    async deleteBodies(keys) {
      const cache = await open();
      await Promise.all(keys.map((key) => cache.delete(bodyRequest(key))));
    },
  };
}

let shared;
/** The app's one media store, or null on the website (whose browser cache already works) and without CacheStorage. */
export function nativeMediaStore() {
  if (shared !== undefined) return shared;
  shared = null;
  try {
    if (isNativeTrial() && typeof globalThis.caches?.open === 'function') {
      shared = createPersistentMediaCache({ backend: createCacheStorageMediaBackend(), boundary: nativeSessionBoundary });
    }
  } catch { shared = null; }
  return shared;
}
