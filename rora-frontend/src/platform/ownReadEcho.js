/**
 * Our own read credit rings our own open view: the server rings every open
 * view of a thread whose read mark moved, this one included, by design (8B
 * server update, 2026-10-02). Rereading for that doorbell fetches only what is
 * already on screen, one full conversation load per incoming message.
 *
 * `expect(key)` when the read is sent (the doorbell can arrive before the
 * read's own answer), `cancel(key)` if the read fails. The next doorbell for
 * that thread within `windowMs` is the echo and is folded; only one per read,
 * so any other change still rereads. A resync is never folded (the caller
 * passes doorbells only).
 */
export function createOwnReadEchoFold({ windowMs = 1500, now = Date.now } = {}) {
  const expected = new Map();
  return {
    expect(key) { expected.set(String(key), now() + windowMs); },
    cancel(key) { expected.delete(String(key)); },
    consume(key) {
      const until = expected.get(String(key));
      if (until === undefined) return false;
      expected.delete(String(key));
      return now() <= until;
    },
  };
}
