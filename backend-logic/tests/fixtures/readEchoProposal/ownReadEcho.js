/**
 * PROPOSED shared-client change (Phase 8B follow-up, server report
 * docs/reports/phase8b-followup-messages-2026-10-03.md). Replaces
 * rora-frontend/src/platform/ownReadEcho.js (9324bdf2, blob b5718374).
 *
 * Our own read credit rings our own open view: the server rings every open
 * view of a thread whose read mark moved, this one included. Rereading the
 * whole conversation for that doorbell fetches what is already on screen.
 *
 * The fold is exact. Each read this view sends carries a fresh random echo id
 * (`expect(key)` mints and returns it; the read posts it as `{ echo }`), and the
 * server puts that id, as `ring`, on the one doorbell that read itself rings.
 * Every other doorbell carries a ring of its own, random, in the same shape, so
 * a doorbell is this view's echo only if its ring is one this view minted --
 * never "the next doorbell after a read". The echo changes nothing on screen
 * (it is our own read mark), so it is not fetched at all. Every other doorbell,
 * and every resync, is a full reread, exactly as without a fold.
 *
 * Why the old rule could not be made safe with the read answer's `changed`:
 * `changed: true` says a doorbell was rung, not which one arrives next. A
 * doorbell lost in a reconnect gap or a slow-client resync, or one read's
 * answer settling another read's fold, let an edit or a delete be folded into
 * a since load and never reread (server proof `messagesReadEcho.pgproof.mjs`,
 * CE1-CE3).
 *
 * A read that moved nothing rings nothing; its id simply expires. A late echo
 * (after `windowMs`) is an ordinary doorbell: one extra reread, never a loss.
 */
export function createOwnReadEchoFold({ windowMs = 30_000, now = Date.now, mint = mintEcho } = {}) {
  const expected = new Map(); // echo id -> { key, until }
  const prune = () => { const at = now(); for (const [id, entry] of expected) if (at > entry.until) expected.delete(id); };
  return {
    /** A read is about to be sent: the echo id it carries. */
    expect(key) {
      prune();
      const id = mint();
      expected.set(id, { key: String(key), until: now() + windowMs });
      return id;
    },
    /** The read failed: its id can no longer ring. */
    cancel(_key, id) { if (id != null) expected.delete(String(id)); },
    /** Is this doorbell (by its ring) the echo of one of our reads for `key`? Once per id. */
    consume(key, ring) {
      if (typeof ring !== "string" || !ring) return false;
      const entry = expected.get(ring);
      if (!entry || entry.key !== String(key)) return false;
      expected.delete(ring);
      return now() <= entry.until;
    },
    pending: () => expected.size,
  };
}

/**
 * What a thread event asks for: "resync" (the stream reconnected or a new
 * subscription was accepted), "echo" (our own read's doorbell: nothing to
 * fetch), or "doorbell" (reread the conversation).
 */
export function classifyThreadEvent(fold, key, eventType, ring = null) {
  if (eventType !== "UPDATE") return "resync";
  return fold.consume(key, ring) ? "echo" : "doorbell";
}

function mintEcho() {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
