/**
 * Our own read credit rings our own open view: the server rings every open
 * view of a thread whose read mark moved, this one included, by design (8B
 * server update, 2026-10-02). Rereading the whole conversation for that
 * doorbell fetches what is already on screen.
 *
 * `expect(key)` when a read is sent (the doorbell can arrive before the
 * read's own answer). The next doorbell for that thread within `windowMs` is
 * classified "echo": the caller fetches only what is newer than its cursor
 * instead of rereading everything, so a message that rang at the same moment
 * still arrives. One per read; any later doorbell, and every resync, is a
 * full reread.
 *
 * A Main thread's doorbell carries no kind (8B round 3: a new message, an
 * edit, a delete and a read mark all ring the same content-free frame), so a
 * fold is only right if this read really rang. `settle(key, moved)` when the
 * read answers: `moved` is true only when the server says the mark moved.
 * Otherwise the window closes, and if it already folded a doorbell, that
 * doorbell may have been someone's edit or delete: `settle` returns true and
 * the caller rereads the conversation.
 */
export function createOwnReadEchoFold({ windowMs = 1500, now = Date.now } = {}) {
  const expected = new Map();
  // Keys whose window folded a doorbell before the read was confirmed.
  const unconfirmedFolds = new Set();
  return {
    expect(key) {
      const k = String(key);
      expected.set(k, { until: now() + windowMs, confirmed: false });
      unconfirmedFolds.delete(k);
    },
    /** The read answered. Returns true when a folded doorbell must be reread. */
    settle(key, moved) {
      const k = String(key);
      if (moved === true) {
        const entry = expected.get(k);
        if (entry) entry.confirmed = true;
        unconfirmedFolds.delete(k);
        return false;
      }
      expected.delete(k);
      const reread = unconfirmedFolds.has(k);
      unconfirmedFolds.delete(k);
      return reread;
    },
    cancel(key) { return this.settle(key, false); },
    consume(key) {
      const k = String(key);
      const entry = expected.get(k);
      if (entry === undefined) return false;
      expected.delete(k);
      if (now() > entry.until) return false;
      if (!entry.confirmed) unconfirmedFolds.add(k);
      return true;
    },
  };
}

/**
 * What a thread event asks for: "resync" (the stream reconnected or a new
 * subscription was accepted; never folded, and the expected echo stays
 * armed), "echo" (fetch what is new since the cursor), or "doorbell" (reread
 * the conversation).
 */
export function classifyThreadEvent(fold, key, eventType) {
  if (eventType !== "UPDATE") return "resync";
  return fold.consume(key) ? "echo" : "doorbell";
}
