/**
 * Our own read credit rings our own open view: the server rings every open
 * view of a thread whose read mark moved, this one included, by design (8B
 * server update, 2026-10-02). Rereading the whole conversation for that
 * doorbell fetches what is already on screen.
 *
 * `expect(key)` when a read that will move the mark is sent (the doorbell can
 * arrive before the read's own answer), `cancel(key)` if the read fails. The
 * next doorbell for that thread within `windowMs` is classified "echo": the
 * caller fetches only what is newer than its cursor instead of rereading
 * everything, so a message that rang at the same moment still arrives. One
 * per read; any later doorbell, and every resync, is a full reread.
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

/**
 * What a thread event asks for: "resync" (the stream reconnected; never
 * folded and the expected echo stays armed), "echo" (fetch what is new since
 * the cursor), or "doorbell" (reread the conversation).
 */
export function classifyThreadEvent(fold, key, eventType) {
  if (eventType !== "UPDATE") return "resync";
  return fold.consume(key) ? "echo" : "doorbell";
}
