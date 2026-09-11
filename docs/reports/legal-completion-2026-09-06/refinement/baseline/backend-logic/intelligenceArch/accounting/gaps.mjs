// Intelligence Core — accounting gaps.
//
// The honest half of the durability guarantee.
//
// Rora claims BEST-EFFORT WITH OBSERVABLE GAPS. It does not claim at-least-once
// and it does not claim exactly-once. The earlier draft of this design proposed
// a local JSONL spool drained at boot and called that durable; it is not, on an
// ephemeral container filesystem a redeploy erases precisely the evidence the
// spool existed to protect.
//
// So instead of a durability claim the system cannot keep, the loss is made
// VISIBLE. A gap record names the shape of what was lost — workload, provider,
// model, when, how many attempts — and never invents an amount.

export const GAP_REASON = Object.freeze({
  WRITE_FAILED: "write_failed",
  BUFFER_OVERFLOW: "buffer_overflow",
  PROCESS_EXIT: "process_exit",
});

export function createGapTracker({ model, logger }) {
  // In-memory counters, so health can answer even while the database that would
  // store the gap is the thing that is down.
  const state = { total: 0, lastAt: null, lastReason: null, oldestUnrecordedAt: null };

  async function record({ reason, attempts = [], detail = null }) {
    state.total += attempts.length || 1;
    state.lastAt = new Date().toISOString();
    state.lastReason = reason;
    const first = attempts[0] || null;
    if (first?.startedAt && !state.oldestUnrecordedAt) {
      state.oldestUnrecordedAt = new Date(first.startedAt).toISOString();
    }
    try {
      await model.recordGap({
        reason,
        workload: first?.workload ?? null,
        provider: first?.provider ?? null,
        model: first?.model ?? null,
        attempt_count: Math.max(1, attempts.length),
        occurred_at: first?.startedAt ? new Date(first.startedAt).toISOString() : null,
        detail: detail ? String(detail).slice(0, 500) : null,
      });
    } catch (error) {
      // The gap writer is the last line. There is nothing further to try.
      logger?.error?.({ context: "intelligenceAccounting", err: String(error?.message || error) },
        "Could not record an accounting gap — the loss is counted in memory only");
    }
  }

  function snapshot() {
    return Object.freeze({ ...state });
  }

  return Object.freeze({ record, snapshot, GAP_REASON });
}
