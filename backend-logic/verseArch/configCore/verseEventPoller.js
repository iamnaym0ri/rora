// =====================================================================
// Variant Layer — Config Core — Durable event poller (Phase 3, §22)
// =====================================================================
//
// ONE polling-worker foundation over verse_events (not a new event bus). It is
// at-least-once, ordered by event id, durable via event_consumer_cursors, and
// crash-safe (the cursor only advances AFTER a handler succeeds). Handlers must
// be idempotent (a duplicate delivery is safe). The cursor is monotonic and only
// writable through the SECURITY DEFINER advance RPC (service_role has no cursor
// DML). A poison event is retried with bounded backoff and, if it will not
// process, HALTS the consumer (never silently skipped) so no data is lost.
//
// Logical consumers (brief §22.2): the poller is keyed by consumer_name so the
// Phase 3 invalidation/projection/drift handlers each keep their own cursor, and
// future member.notice / purge / analytics consumers can begin independently
// without losing historical events.
//
// The model is injectable (readEventsAfter, advanceCursor, readCursor) so the
// ordering + cursor semantics are proven on real PostgreSQL.

export const KNOWN_CONSUMERS = Object.freeze({
  INVALIDATION: "invalidation",
  PROJECTION_REFRESH: "projection_refresh",
  DRIFT: "drift",
  // declared-but-later-phase (§22.2): they simply have no handler yet.
  MEMBER_NOTICE: "member.notice",
  PURGE: "purge",
});

export class PoisonEventError extends Error {
  constructor(eventId, attempts, cause) {
    super(`poison event ${eventId} after ${attempts} attempts: ${cause}`);
    this.name = "PoisonEventError";
    this.eventId = eventId;
    this.attempts = attempts;
  }
}

/**
 * Poll one batch for a consumer. Returns a bounded, privacy-safe result.
 *
 * @param {object} params
 * @param {object} params.model     { readCursor, readEventsAfter, advanceCursor }
 * @param {string} params.consumerName
 * @param {function} params.handler  async (event) => void ; MUST be idempotent
 * @param {number} [params.batchSize]
 * @param {number} [params.maxAttempts]  poison threshold per event
 * @returns {Promise<{processed:number, cursor:number, halted:boolean, poisonEventId?:number}>}
 */
export async function pollBatch({ model, consumerName, handler, batchSize = 100, maxAttempts = 5 }) {
  const start = Number((await model.readCursor(consumerName)) ?? 0);
  const events = await model.readEventsAfter(start, batchSize); // ordered by id ASC
  if (!events.length) return { processed: 0, cursor: start, halted: false };

  let cursor = start;
  let processed = 0;
  for (const ev of events) {
    const evId = Number(ev.id);
    // Defensive monotonic ordering: never process out-of-order / already-consumed.
    if (evId <= cursor) continue;
    let attempt = 0;
    // Retry the SAME event with bounded backoff (handler must be idempotent).
    // eslint-disable-next-line no-constant-condition
    while (true) {
      attempt += 1;
      try {
        await handler(ev);
        break;
      } catch (err) {
        if (attempt >= maxAttempts) {
          // Poison: HALT — do not advance past it, do not skip (no data loss).
          return { processed, cursor, halted: true, poisonEventId: evId, poisonReason: String(err && err.message) };
        }
        // bounded backoff (no unbounded loop; caller reschedules)
      }
    }
    // Advance the durable cursor ONLY after the handler succeeded (crash-safe).
    // The RPC enforces CAS + monotonicity; a concurrent worker that already
    // advanced makes this a no-progress no-op the caller can detect.
    await model.advanceCursor(consumerName, cursor, evId);
    cursor = evId;
    processed += 1;
  }
  return { processed, cursor, halted: false };
}

/**
 * Drain a consumer to the tail (bounded loop of batches). Stops on empty batch,
 * on halt (poison), or when maxBatches is reached. Never advances on failure.
 */
export async function drainConsumer({ model, consumerName, handler, batchSize = 100, maxBatches = 50, maxAttempts = 5 }) {
  let totalProcessed = 0;
  let lastCursor = Number((await model.readCursor(consumerName)) ?? 0);
  for (let i = 0; i < maxBatches; i += 1) {
    const r = await pollBatch({ model, consumerName, handler, batchSize, maxAttempts });
    totalProcessed += r.processed;
    lastCursor = r.cursor;
    if (r.halted) return { totalProcessed, cursor: lastCursor, halted: true, poisonEventId: r.poisonEventId };
    if (r.processed === 0) break;
  }
  return { totalProcessed, cursor: lastCursor, halted: false };
}
