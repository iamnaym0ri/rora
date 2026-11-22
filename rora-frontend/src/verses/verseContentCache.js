// Refinement list 02 (owner, 22 Nov 2026: "cache as much repetitive data"). Re-entering a Verse in the same app
// session shows what it last read at once, and the Verse then refreshes quietly over it.
//
//   · In memory only, for this app session: nothing is written to storage.
//   · Per account: every entry is filed under the session boundary's generation and account, and the whole cache is
//     dropped when the boundary resets (logout, account switch, a lost session).
//   · Only what a read returned (JSON-shaped rows, cursors, the shell's payload). Never image bytes: a picture is its
//     URL here, and its bytes come from the device's own HTTP cache.
//   · Bounded: each kind keeps its most recently used entries.
//
// Pure apart from the boundary it is handed, so it runs under plain node.

import { nativeSessionBoundary } from '../platform/sessionBoundary.js';

const LIMIT = 24;

export function createVerseContentCache(boundary, { limit = LIMIT } = {}) {
  const kinds = new Map();
  const scope = () => {
    const account = boundary?.account?.();
    return account == null || account === '' ? null : `${boundary.capture()}:${account}`;
  };
  const keyOf = key => (typeof key === 'string' ? key : JSON.stringify(key ?? null));
  const clear = () => kinds.clear();
  boundary?.onReset?.(clear);
  return {
    /** What was last stored for `key` under this account, or undefined. */
    read(kind, key) {
      const owner = scope();
      if (!owner) return undefined;
      const entries = kinds.get(kind);
      const id = `${owner}|${keyOf(key)}`;
      if (!entries?.has(id)) return undefined;
      const value = entries.get(id);
      entries.delete(id);
      entries.set(id, value);
      return value;
    },
    /** Remembers `value` for `key` under this account. `undefined` or `null` forgets it. */
    write(kind, key, value) {
      const owner = scope();
      if (!owner) return;
      if (!kinds.has(kind)) kinds.set(kind, new Map());
      const entries = kinds.get(kind);
      const id = `${owner}|${keyOf(key)}`;
      entries.delete(id);
      if (value === undefined || value === null) return;
      entries.set(id, value);
      while (entries.size > limit) entries.delete(entries.keys().next().value);
    },
    forget(kind, key) { this.write(kind, key, null); },
    clear,
    size(kind) { return kinds.get(kind)?.size || 0; },
  };
}

// The app's one cache, on the native session boundary (logout and account switches reset it).
export const verseContentCache = createVerseContentCache(nativeSessionBoundary);
