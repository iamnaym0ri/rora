// =====================================================================
// Variant Layer — Config Core — Rora realtime invalidation (Phase 3, §21)
// =====================================================================
//
// A best-effort, in-process Rora gateway doorbell emitted after Config Core has
// committed. It carries only a revision marker; configuration remains available
// exclusively from the authoritative HTTP read. A disabled/down gateway can
// never block or corrupt the committed transaction.

import { emitVerseConfigInvalidated } from "../../realtimeArch/realtimeEmit.js";

/**
 * Emit a bounded, privacy-safe config invalidation for a Verse. Best-effort:
 * NEVER throws. Safe to call fire-and-forget from a commit path.
 */
export async function broadcastVerseConfigInvalidation({ verseId, configRevision }) {
  try {
    const delivered = emitVerseConfigInvalidated({ verseId, configRevision });
    // Zero connected subscribers is a normal accepted no-op, not a transport
    // failure. Durable invalidation workers must advance their cursor whether or
    // not an owner currently has this Verse open.
    return { emitted: true, delivered, transport: "rora_gateway" };
  } catch (err) {
    return { emitted: false, error: String(err && err.message) };
  }
}
